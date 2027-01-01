# Native Wry recovery

KaiWriter's `src-tauri/Cargo.toml` deliberately patches Wry to a local directory, `src-tauri/vendor/wry`. A clean checkout currently lacks that directory. Do not remove the patch or assume the crates.io version contains KaiWriter's original changes.

## Develop on macOS

1. Stop the existing Vite or Tauri process with Ctrl+C.
2. From the existing KaiWriter repository, install JavaScript dependencies with `npm ci` if needed.
3. Prefer restoring the original `src-tauri/vendor/wry` from an authorised backup. Then run `npm run desktop:dev` as usual.
4. If the original source cannot be found, run `npm run desktop:recover`. This explicit command downloads the exact Wry version from `Cargo.lock` using Cargo and stages it in the missing directory, then starts Tauri development. Internet access, a working current Rust/Cargo toolchain and macOS development tools are required.

The recovery never replaces an existing Wry directory. It leaves a development-only marker and records the downloaded crate archive SHA-256. Only the generated fallback is marked; an existing local custom source is not independently certified. Do not add the generated vendor directory to Git, remove its marker, or ship it. `desktop:build` and `native:release` intentionally reject a marked fallback. Restore the original source, review its provenance, and verify all native functions before a production build. To replace a fallback, stop Tauri, move the marked vendor directory to a safe temporary location, then restore the authorised original; do not overwrite existing work.

## Phone scan

The web development server remains usable without Rust: `npm run dev`. Open Scan Centre on the computer and choose Receive from phone. Use a phone on the same trusted local network, scan the QR code, capture an image, then send it to the computer. The local receive session is temporary and the local HTTP connection is not encrypted. Check that the image appears in the computer's Scan Centre and can be saved or processed. A packaged desktop application does not yet provide the development server's phone receiver; native packaging and physical phone verification are separate release gates.

## Checks

`npm run test:native-wry` exercises missing, existing, fallback, failed download, version mismatch and release safety using temporary fixtures. The macOS workflow checks actual upstream recovery and Rust compilation without signing or publishing. Neither a successful compilation nor the fallback proves restoration of the missing custom Wry behavior.
