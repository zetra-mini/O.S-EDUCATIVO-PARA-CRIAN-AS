"""
Script Python para Blender (3.x / 4.x) — Gerador do Robô JARVIS Kids 3D.
Como usar:
1. Abra o Blender (blender.org) -> clique na aba "Scripting" no topo.
2. Clique em "New" (ou "Open" e selecione este arquivo).
3. Clique no botão Play (Run Script).
4. Para usar no app mobile/web: File -> Export -> glTF 2.0 (.glb).
"""

import math
import bpy


def limpar_cena():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def criar_material(nome, cor_rgba, metallic=0.1, roughness=0.25, emission_rgba=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = cor_rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emission_rgba is not None:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = emission_rgba
                bsdf.inputs["Emission Strength"].default_value = emission_strength
            elif "Emission" in bsdf.inputs:
                bsdf.inputs["Emission"].default_value = emission_rgba
                if "Emission Strength" in bsdf.inputs:
                    bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def suavizar(obj):
    if obj and obj.type == "MESH":
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.shade_smooth()


def construir_jarvis_3d():
    limpar_cena()

    # Coleção principal
    colecao = bpy.data.collections.new("Jarvis_Kids_3D")
    bpy.context.scene.collection.children.link(colecao)

    def mover_para_colecao(obj):
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        colecao.objects.link(obj)
        return obj

    # Materiais
    mat_branco = criar_material("Jarvis_Branco_Fosco", (0.94, 0.96, 1.0, 1.0), metallic=0.15, roughness=0.22)
    mat_azul_borda = criar_material("Jarvis_Azul_Metal", (0.08, 0.45, 0.85, 1.0), metallic=0.55, roughness=0.25)
    mat_visor = criar_material("Jarvis_Visor_Escuro", (0.02, 0.05, 0.11, 1.0), metallic=0.1, roughness=0.08)
    mat_ciano_neon = criar_material(
        "Jarvis_Ciano_Neon",
        (0.0, 0.94, 1.0, 1.0),
        metallic=0.0,
        roughness=0.1,
        emission_rgba=(0.0, 0.94, 1.0, 1.0),
        emission_strength=6.0,
    )
    mat_ouro = criar_material(
        "Jarvis_Ouro_Reator",
        (1.0, 0.72, 0.12, 1.0),
        metallic=0.8,
        roughness=0.2,
        emission_rgba=(1.0, 0.65, 0.05, 1.0),
        emission_strength=1.5,
    )

    # 1. CORPO OVAL
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=0.62, location=(0, 0, 0.72))
    corpo = mover_para_colecao(bpy.context.active_object)
    corpo.name = "Corpo"
    corpo.scale = (1.0, 0.85, 1.15)
    corpo.data.materials.append(mat_branco)
    suavizar(corpo)

    # Anel azul da cintura/base do corpo
    bpy.ops.mesh.primitive_torus_add(
        major_segments=48, minor_segments=16, major_radius=0.45, minor_radius=0.04, location=(0, 0, 0.25)
    )
    anel_base = mover_para_colecao(bpy.context.active_object)
    anel_base.name = "Anel_Base_Neon"
    anel_base.data.materials.append(mat_ciano_neon)
    suavizar(anel_base)

    # 2. REATOR ARC NO PEITO
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.22, depth=0.08, location=(0, -0.52, 0.78), rotation=(math.radians(90), 0, 0))
    reator_aro = mover_para_colecao(bpy.context.active_object)
    reator_aro.name = "Reator_Aro_Ouro"
    reator_aro.data.materials.append(mat_ouro)
    suavizar(reator_aro)

    bpy.ops.mesh.primitive_cylinder_add(vertices=3, radius=0.14, depth=0.09, location=(0, -0.535, 0.78), rotation=(math.radians(90), 0, 0))
    reator_nucleo = mover_para_colecao(bpy.context.active_object)
    reator_nucleo.name = "Reator_Nucleo_Ciano"
    reator_nucleo.data.materials.append(mat_ciano_neon)

    # 3. CABEÇA ARREDONDADA
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=0.72, location=(0, 0, 1.82))
    cabeca = mover_para_colecao(bpy.context.active_object)
    cabeca.name = "Cabeca"
    cabeca.scale = (1.18, 0.92, 0.88)
    cabeca.data.materials.append(mat_branco)
    suavizar(cabeca)

    # Visor escuro frontal
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=0.58, location=(0, -0.18, 1.82))
    visor = mover_para_colecao(bpy.context.active_object)
    visor.name = "Visor_Frontal"
    visor.scale = (1.12, 0.82, 0.78)
    visor.data.materials.append(mat_visor)
    suavizar(visor)

    # Olhos neon ciano (Esquerdo e Direito)
    for lado, sx in [("Esquerdo", -0.23), ("Direito", 0.23)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=0.11, location=(sx, -0.63, 1.88))
        olho = mover_para_colecao(bpy.context.active_object)
        olho.name = f"Olho_{lado}"
        olho.scale = (1.0, 0.45, 1.15)
        olho.data.materials.append(mat_ciano_neon)
        suavizar(olho)

        # Fones laterais (orelhas)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=32,
            radius=0.22,
            depth=0.14,
            location=(sx * 3.7, 0, 1.82),
            rotation=(0, math.radians(90), 0),
        )
        fone = mover_para_colecao(bpy.context.active_object)
        fone.name = f"Fone_{lado}"
        fone.data.materials.append(mat_azul_borda)
        suavizar(fone)

    # Sorriso neon curvo
    bpy.ops.mesh.primitive_torus_add(
        major_segments=32,
        minor_segments=12,
        major_radius=0.15,
        minor_radius=0.022,
        location=(0, -0.64, 1.72),
        rotation=(math.radians(78), 0, 0),
    )
    sorriso = mover_para_colecao(bpy.context.active_object)
    sorriso.name = "Sorriso_Neon"
    sorriso.scale = (1.1, 0.55, 0.55)
    sorriso.data.materials.append(mat_ciano_neon)
    suavizar(sorriso)

    # 4. ANTENA NO TOPO
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.035, depth=0.32, location=(0, 0, 2.56))
    haste = mover_para_colecao(bpy.context.active_object)
    haste.name = "Antena_Haste"
    haste.data.materials.append(mat_azul_borda)
    suavizar(haste)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.095, location=(0, 0, 2.75))
    bola_antena = mover_para_colecao(bpy.context.active_object)
    bola_antena.name = "Antena_Luz"
    bola_antena.data.materials.append(mat_ciano_neon)
    suavizar(bola_antena)

    # 5. BRACINHOS FLUTUANTES
    for lado, sx in [("Esquerdo", -0.95), ("Direito", 0.95)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=0.18, location=(sx, -0.05, 0.82))
        braco = mover_para_colecao(bpy.context.active_object)
        braco.name = f"Braco_{lado}"
        braco.scale = (0.85, 0.85, 1.55)
        braco.data.materials.append(mat_branco)
        suavizar(braco)

        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.11, location=(sx, -0.05, 0.57))
        ponta = mover_para_colecao(bpy.context.active_object)
        ponta.name = f"Mao_{lado}_Luz"
        ponta.data.materials.append(mat_ciano_neon)
        suavizar(ponta)

    # 6. ILUMINAÇÃO E CÂMERA PARA RENDER RÁPIDO
    bpy.ops.object.light_add(type="AREA", location=(2.2, -3.0, 3.2))
    luz_principal = mover_para_colecao(bpy.context.active_object)
    luz_principal.data.energy = 250
    luz_principal.data.size = 3.0

    bpy.ops.object.light_add(type="POINT", location=(-2.5, 1.5, 2.2))
    luz_recorte = mover_para_colecao(bpy.context.active_object)
    luz_recorte.data.energy = 120
    luz_recorte.data.color = (0.2, 0.85, 1.0)

    bpy.ops.object.camera_add(location=(0, -4.6, 1.45), rotation=(math.radians(86), 0, 0))
    cam = mover_para_colecao(bpy.context.active_object)
    bpy.context.scene.camera = cam

    print("JARVIS 3D criado com sucesso! Exporte em File -> Export -> glTF 2.0 (.glb) para usar no app.")


if __name__ == "__main__":
    construir_jarvis_3d()
