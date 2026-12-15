# Vault Voice — React Native client

Andrei, 2026-12-15: every client contribution is React Native +
react-native-web, never declarative; server plugins stay TypeScript with RN
settings UI; Android reuses the same modules straight.

One platform-neutral tree: iOS and Android render it with react-native, web
renders the identical source with the host bundler aliasing
`react-native` -> `react-native-web`. Only View/Text/Pressable/ScrollView/
TextInput/Switch/StyleSheet/useColorScheme. No Platform branches, native
modules, DOM, URLs, bearer tokens or secrets in this client; everything
privileged is injected by the host behind the interface in `src/index.tsx`,
the same shape on all three platforms.

## Honest state

This is real RN source, typechecked. It is **not installable or downloadable
today**, and the declarative artifact (where one exists) is not deleted yet,
because deleting it before the host exists would ship a product that runs
nowhere. Gates, in order:

1. MPS / module standard gains an RN frontend mode.
2. Shared bridge: audio.capture/playback host capabilities with consent, function.invoke, settings.own, contribution placement.
3. RN hosts on iOS, Android and web registering that same bridge
   (bridge 0.1.0 today is records CRUD + navigation/haptics/diagnostics).
4. Store/distribution, signing and publishing decisions — untouched here.

Then the declarative frontend goes in the same change that switches the
manifest. No screenshot or dummy data is presented as a working surface.

Verify: `npm install && npm run typecheck` in this directory (client/ is
deliberately outside the root tsconfig, so the server/core build is unchanged).
