{
  description = "YearInPixels Tauri dev shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems =
        f:
        nixpkgs.lib.genAttrs systems (
          system:
          f (
            import nixpkgs {
              inherit system;
              config.allowUnfree = true;
              config.android_sdk.accept_license = true;
            }
          )
        );
    in
    {
      devShells = forAllSystems (
        pkgs:
        let
          overrides = builtins.fromTOML (builtins.readFile ./rust-toolchain.toml);
          libPath =
            with pkgs;
            lib.makeLibraryPath [
              # load external libraries that you need in your rust project here
            ];
          mkDevShell =
            android:
            pkgs.mkShell {
              nativeBuildInputs = with pkgs; [
                pkg-config
                gobject-introspection
                cargo
                nodejs
              ];
              buildInputs =
                with pkgs;
                [
                  clang
                  llvmPackages_20.bintools
                  rustup
                  at-spi2-atk
                  atkmm
                  cairo
                  gdk-pixbuf
                  glib
                  gtk3
                  harfbuzz
                  librsvg
                  libsoup_3
                  pango
                  webkitgtk_4_1
                  openssl
                  xdg-utils
                ]
                ++ lib.optionals android [
                  android-studio
                  androidenv.androidPkgs.platform-tools
                ];

              RUSTC_VERSION = overrides.toolchain.channel;

              # https://github.com/rust-lang/rust-bindgen#environment-variables
              LIBCLANG_PATH = pkgs.lib.makeLibraryPath [ pkgs.llvmPackages_latest.libclang.lib ];

              shellHook =
                ''
                  export PATH=$PATH:''${CARGO_HOME:-~/.cargo}/bin
                  export RUSTUP_TOOLCHAIN=${overrides.toolchain.channel}
                ''
                + pkgs.lib.optionalString android ''
                  export ANDROID_HOME="$HOME/Android/Sdk"
                  export ANDROID_SDK_ROOT="$ANDROID_HOME"
                  export PATH="$PATH:$ANDROID_HOME/platform-tools"
                '';

              # Add precompiled library to rustc search path
              RUSTFLAGS = (
                builtins.map (a: ''-L ${a}/lib'') [
                  # add libraries here (e.g. pkgs.libvmi)
                ]
              );

              LD_LIBRARY_PATH = libPath;

              # Add glibc, clang, glib, and other headers to bindgen search path
              BINDGEN_EXTRA_CLANG_ARGS =
                # Includes normal include path
                (builtins.map (a: ''-I"${a}/include"'') [
                  # add dev libraries here (e.g. pkgs.libvmi.dev)
                  pkgs.glibc.dev
                ])
                # Includes with special directory paths
                ++ [
                  ''-I"${pkgs.llvmPackages_latest.libclang.lib}/lib/clang/${pkgs.llvmPackages_latest.libclang.version}/include"''
                  ''-I"${pkgs.glib.dev}/include/glib-2.0"''
                  ''-I${pkgs.glib.out}/lib/glib-2.0/include/''
                ];
            };
        in
        {
          default = mkDevShell false;
          android = mkDevShell true;
        }
      );
    };
}
