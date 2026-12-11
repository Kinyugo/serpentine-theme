# Sandbox for checking the theme in a real VS Code: pinned VS Code, language servers and toolchains, a headless X
# display, and nothing from the host's VS Code. Build and use it through scripts/sandbox/run.sh.
FROM ubuntu:24.04

ARG VSCODE_VERSION=1.143.1
ARG NODE_VERSION=24.11.0
ARG UID=1000
ARG GID=1000
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl xz-utils procps rsync git \
      xvfb imagemagick fonts-jetbrains-mono fonts-inter \
      python3 python3-venv \
    && rm -rf /var/lib/apt/lists/*

# VS Code itself, the Microsoft build (Pylance only runs there). Electron's sandbox needs privileges a container
# doesn't have, so `code` always passes --no-sandbox.
RUN curl -fsSL --retry 5 --retry-all-errors -o /tmp/code.deb \
      "https://update.code.visualstudio.com/${VSCODE_VERSION}/linux-deb-x64/stable" \
    && apt-get update && apt-get install -y --no-install-recommends /tmp/code.deb \
    && rm -rf /tmp/code.deb /var/lib/apt/lists/* \
    && printf '#!/bin/sh\nexec /usr/bin/code --no-sandbox "$@"\n' > /usr/local/bin/code \
    && chmod +x /usr/local/bin/code

# Python: uv, as the Python showcase uses it
COPY --from=ghcr.io/astral-sh/uv:0.9.5 /uv /uvx /usr/local/bin/

# Node: the theme build, the TypeScript showcase
RUN curl -fsSL --retry 5 --retry-all-errors \
      "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" \
    | tar -xJ -C /usr/local --strip-components=1 --exclude='*.md' --exclude=LICENSE

# Toolchains for the showcase ports, each the way its users install it. apt where Ubuntu's is current enough. (VS
# Code's package adds its own apt source without the key; it is pinned above, so drop the source.)
RUN rm -f /etc/apt/sources.list.d/vscode* && apt-get update && apt-get install -y --no-install-recommends \
      build-essential cmake pkg-config libcurl4-openssl-dev clang-format \
      openjdk-21-jdk-headless maven \
      php8.3-cli php8.3-curl php8.3-xml php8.3-mbstring composer unzip \
      ruby-full \
      erlang-nox erlang-dev erlang-src \
    && rm -rf /var/lib/apt/lists/*

# Go and gopls
ARG GO_VERSION=1.24.5
ARG GOPLS_VERSION=v0.19.1
RUN curl -fsSL --retry 5 --retry-all-errors "https://go.dev/dl/go${GO_VERSION}.linux-amd64.tar.gz" | tar -xz -C /usr/local \
    && GOBIN=/usr/local/bin GOPATH=/tmp/gopath GOCACHE=/tmp/gocache /usr/local/go/bin/go install golang.org/x/tools/gopls@${GOPLS_VERSION} \
    && rm -rf /tmp/gopath /tmp/gocache

# Rust through rustup (rust-src for rust-analyzer's view of std), shared by every user
ARG RUST_VERSION=1.88.0
ENV RUSTUP_HOME=/usr/local/rustup PATH=/usr/local/cargo/bin:/usr/local/go/bin:/usr/local/dotnet:$PATH
RUN curl -fsSL --retry 5 --retry-all-errors https://sh.rustup.rs \
    | CARGO_HOME=/usr/local/cargo sh -s -- -y --no-modify-path --profile minimal \
        --default-toolchain "$RUST_VERSION" -c clippy,rustfmt,rust-src \
    && chmod -R a+rX /usr/local/rustup /usr/local/cargo

# .NET SDK for the C# port, and the runtime the C# extension's Roslyn server needs (it would download one at startup)
ARG DOTNET_VERSION=9.0.320
ARG DOTNET_SERVER_VERSION=10.0.14
RUN curl -fsSL --retry 5 --retry-all-errors -o /tmp/dotnet-install.sh https://dot.net/v1/dotnet-install.sh \
    && bash /tmp/dotnet-install.sh --version "$DOTNET_VERSION" --install-dir /usr/local/dotnet \
    && bash /tmp/dotnet-install.sh --runtime dotnet --version "$DOTNET_SERVER_VERSION" --install-dir /usr/local/dotnet \
    && rm /tmp/dotnet-install.sh && /usr/local/dotnet/dotnet --list-runtimes
ENV DOTNET_ROOT=/usr/local/dotnet DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1

# Elixir, the precompiled release for Ubuntu's Erlang/OTP
ARG ELIXIR_VERSION=1.18.4
RUN curl -fsSL --retry 5 --retry-all-errors -o /tmp/elixir.zip \
      "https://builds.hex.pm/builds/elixir/v${ELIXIR_VERSION}-otp-25.zip" \
    && unzip -q /tmp/elixir.zip -d /usr/local/elixir && rm /tmp/elixir.zip
ENV PATH=/usr/local/elixir/bin:$PATH

# Ruby LSP, the server the Ruby extension runs (system gem, found through GEM_PATH)
ARG RUBY_LSP_VERSION=0.26.11
RUN gem install --no-document ruby-lsp -v "$RUBY_LSP_VERSION" && gem list ruby-lsp
# Ruby LSP's own bundle adds the `debug` gem; without it installed the server can't start offline
ARG RUBY_DEBUG_VERSION=1.11.1
RUN gem install --no-document debug -v "$RUBY_DEBUG_VERSION"
RUN apt-get update && apt-get install -y --no-install-recommends ruby-bundler && rm -rf /var/lib/apt/lists/*

# The host user's uid, so files written to the mounted repo belong to them
RUN userdel -r ubuntu 2>/dev/null; groupadd -g "$GID" dev && useradd -m -u "$UID" -g "$GID" -s /bin/bash dev
USER dev

# Language servers, pinned. TypeScript, JavaScript, HTML, CSS and JSON servers are built into VS Code.
RUN code --install-extension ms-python.debugpy@2026.6.0 \
      --install-extension ms-python.vscode-python-envs@1.40.0 \
    && code --install-extension ms-python.python@2026.10.0 \
    && code --install-extension ms-python.vscode-pylance@2026.4.1
RUN code --install-extension rust-lang.rust-analyzer@0.3.3097 \
      --install-extension golang.go@0.58.0 \
      --install-extension redhat.java@1.58.0 \
      --install-extension ms-dotnettools.vscode-dotnet-runtime@3.2.0 \
      --install-extension ms-dotnettools.csharp@2.160.4 \
      --install-extension ms-vscode.cpptools@1.34.4 \
      --install-extension bmewburn.vscode-intelephense-client@1.18.5 \
      --install-extension Shopify.ruby-lsp@0.10.8 \
      --install-extension JakeBecker.elixir-ls@0.31.1 \
    && code --list-extensions --show-versions

# Geist Mono, the font of the README's pictures (scripts/readme-images.sh). Other captures stay on JetBrains Mono.
ARG GEIST_VERSION=1.10.0
RUN curl -fsSL --retry 5 --retry-all-errors -o /tmp/geist.zip \
      "https://github.com/vercel/geist-font/releases/download/v${GEIST_VERSION}/geist-font-v${GEIST_VERSION}.zip" \
    && python3 -m zipfile -e /tmp/geist.zip /tmp/geist \
    && mkdir -p ~/.local/share/fonts \
    && cp /tmp/geist/geist-font/GeistMono/otf/GeistMono-*.otf ~/.local/share/fonts/ \
    && rm -rf /tmp/geist /tmp/geist.zip && fc-cache -f && fc-match "Geist Mono"

# The Python setup of editors that install from Open VSX (VSCodium, Cursor, Windsurf): Pylance isn't published there,
# so they run the Python extension with basedpyright (the Python extension brings Pylance along: removed again). It
# lives in its own extensions directory, so nothing above loads it; a capture opts in (see scripts/audit/README.md):
#   EXTRA_ARGS="--extensions-dir /home/dev/.vscode-openvsx/extensions" SETTINGS='"python.languageServer": "None",'
ARG BASEDPYRIGHT_VERSION=1.40.2
RUN code --extensions-dir /home/dev/.vscode-openvsx/extensions \
      --install-extension ms-python.debugpy@2026.6.0 \
      --install-extension ms-python.vscode-python-envs@1.40.0 \
    && code --extensions-dir /home/dev/.vscode-openvsx/extensions \
      --install-extension ms-python.python@2026.10.0 \
      --install-extension detachhead.basedpyright@${BASEDPYRIGHT_VERSION} \
    && code --extensions-dir /home/dev/.vscode-openvsx/extensions --uninstall-extension ms-python.vscode-pylance \
    && rm -rf /home/dev/.vscode-openvsx/extensions/ms-python.vscode-pylance-* \
    && code --extensions-dir /home/dev/.vscode-openvsx/extensions --list-extensions --show-versions \
    && ! code --extensions-dir /home/dev/.vscode-openvsx/extensions --list-extensions | grep -i pylance
