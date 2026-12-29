// swift-tools-version: 5.9

import PackageDescription

let package = Package(
    name: "LumiKids",
    platforms: [
        .iOS(.v15),
    ],
    products: [
        .library(
            name: "LumiKids",
            targets: ["LumiKids"]
        ),
    ],
    targets: [
        .target(
            name: "LumiKids",
            path: "Sources"
        ),
    ]
)
