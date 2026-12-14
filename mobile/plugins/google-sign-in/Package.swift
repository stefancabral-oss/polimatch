// swift-tools-version: 5.9
import PackageDescription

// Login nativo do Google no app do iPhone (ICM 93, #392). Só o kit oficial do
// Google; o nome do pacote é o que o Capacitor tira do nome no npm.
let package = Package(
    name: "PolimatchGoogleSignIn",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "PolimatchGoogleSignIn",
            targets: ["GoogleSignInPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", exact: "8.6.3"),
        .package(url: "https://github.com/google/GoogleSignIn-iOS.git", exact: "10.1.0")
    ],
    targets: [
        .target(
            name: "GoogleSignInPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "GoogleSignIn", package: "GoogleSignIn-iOS")
            ],
            path: "ios/Sources/GoogleSignInPlugin")
    ]
)
