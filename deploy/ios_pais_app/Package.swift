// swift-tools-version: 5.9

import PackageDescription

let package = Package(
    name: "JarvisPais",
    platforms: [
        .iOS(.v15),
    ],
    products: [
        // Um projeto xtool deve conter exatamente um produto .library representando o app principal.
        .library(
            name: "JarvisPais",
            targets: ["JarvisPais"]
        ),
    ],
    targets: [
        .target(
            name: "JarvisPais",
            path: "Sources"
        ),
    ]
)
