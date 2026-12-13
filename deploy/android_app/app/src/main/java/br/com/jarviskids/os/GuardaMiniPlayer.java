package br.com.jarviskids.os;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;

/**
 * Quando o tempo do desenho acaba, o vídeo PARA — inclusive o mini reprodutor da Netflix
 * (janelinha "Picture-in-picture"), que o Android não deixa fechar por ser uma janela visível.
 *
 * Como: o Lumi pega o áudio do celular (a Netflix/YouTube pausa quando perde o áudio) e manda
 * o botão "pausar" para o reprodutor. Por 3 minutos, se a criança apertar "play" na janelinha,
 * o Lumi pausa de novo. Uma nova sessão liberada (desenho ou app) solta o áudio na hora.
 *
 * Para tirar a janelinha de vez: Painel dos Pais > Desenhos > "Desligar a janelinha da Netflix"
 * (abre a configuração do Android onde os pais desligam o Picture-in-picture da Netflix).
 */
final class GuardaMiniPlayer {
    private static final long GUARDA_MS = 3 * 60 * 1000L;
    private static final Handler handler = new Handler(Looper.getMainLooper());
    private static volatile long guardaAte = 0L;
    private static AudioFocusRequest pedido;            // Android 8+
    private static AudioManager.OnAudioFocusChangeListener ouvinte;
    private static Context app;

    private GuardaMiniPlayer() {
    }

    /** Tempo acabou: pausa o vídeo que estiver tocando (tela cheia ou mini reprodutor). */
    static void pausarAgora(Context ctx) {
        if (ctx == null) return;
        app = ctx.getApplicationContext();
        handler.removeCallbacksAndMessages(null);
        guardaAte = SystemClock.elapsedRealtime() + GUARDA_MS;
        pegarAudioEPausar();
        // a Netflix às vezes retoma logo depois de perder o áudio: confere de novo
        handler.postDelayed(GuardaMiniPlayer::conferir, 1500L);
        handler.postDelayed(GuardaMiniPlayer::conferir, 6000L);
        // ao encerrar os 3 minutos de guarda, libera o AudioFocus automaticamente
        handler.postDelayed(() -> liberar(app), GUARDA_MS + 1000L);
    }

    /** Uma nova sessão foi liberada (desenho ou app): devolve o áudio para os apps. */
    static void liberar(Context ctx) {
        guardaAte = 0L;
        handler.removeCallbacksAndMessages(null);
        AudioManager am = audio(ctx != null ? ctx : app);
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && pedido != null) {
                am.abandonAudioFocusRequest(pedido);
            } else if (ouvinte != null) {
                am.abandonAudioFocus(ouvinte);
            }
        } catch (Exception ignored) {
        }
    }

    private static boolean guardando() {
        return guardaAte > SystemClock.elapsedRealtime()
                && !CinemaService.isContando()
                && !AppLockMonitorService.temSessaoLivre();
    }

    private static void conferir() {
        if (guardando()) pegarAudioEPausar();
    }

    private static AudioManager audio(Context ctx) {
        try {
            return ctx == null ? null : (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        } catch (Exception e) {
            return null;
        }
    }

    private static void pegarAudioEPausar() {
        AudioManager am = audio(app);
        if (am == null) return;
        if (ouvinte == null) {
            ouvinte = mudanca -> {
                // Alguém (a janelinha da Netflix) pegou o áudio de volta durante a guarda: pausa de novo
                if (mudanca <= 0 && guardando()) handler.postDelayed(GuardaMiniPlayer::conferir, 400L);
            };
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (pedido == null) {
                    pedido = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                            .setAudioAttributes(new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_MEDIA)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE)
                                    .build())
                            .setOnAudioFocusChangeListener(ouvinte, handler)
                            .setWillPauseWhenDucked(true)
                            .build();
                }
                am.requestAudioFocus(pedido);
            } else {
                am.requestAudioFocus(ouvinte, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            }
        } catch (Exception ignored) {
        }
        try {
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PAUSE));
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PAUSE));
        } catch (Exception ignored) {
        }
    }
}
