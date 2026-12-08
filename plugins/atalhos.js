// Plugin de configuração: atalhos ao segurar o ícone do Merreca no Android
// ("Novo gasto" e "Assistente"). São atalhos estáticos do próprio Android, sem biblioteca
// nativa extra: cada um só abre um link merreca://... que o Expo Router já sabe tratar.
// Os atalhos apenas abrem telas; nenhum deles salva ou mostra dados sem passar pelo bloqueio.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withStringsXml } = require('expo/config-plugins');

const ATALHOS = [
  { id: 'novo_gasto', rotulo: 'Novo gasto', longo: 'Registrar um gasto', link: 'merreca://transacao', icone: 'M24,15v18M15,24h18' },
  { id: 'assistente', rotulo: 'Assistente', longo: 'Falar com o assistente', link: 'merreca://assistente', icone: 'M14,16h20a2,2 0 0 1 2,2v11a2,2 0 0 1 -2,2h-12l-6,5v-5h-2a2,2 0 0 1 -2,-2v-11a2,2 0 0 1 2,-2z' },
];

const vetor = (traco) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
  <path android:fillColor="#E8E9EC" android:pathData="M24,0a24,24 0 1 1 0,48a24,24 0 1 1 0,-48z"/>
  <path android:strokeColor="#0B0B0D" android:strokeWidth="3.2" android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000" android:pathData="${traco}"/>
</vector>
`;

function xmlAtalhos(pacote) {
  const itens = ATALHOS.map(
    (a) => `  <shortcut android:shortcutId="${a.id}" android:enabled="true" android:icon="@drawable/atalho_${a.id}"
            android:shortcutShortLabel="@string/atalho_${a.id}" android:shortcutLongLabel="@string/atalho_${a.id}_longo">
    <intent android:action="android.intent.action.VIEW" android:targetPackage="${pacote}"
            android:targetClass="${pacote}.MainActivity" android:data="${a.link}" />
  </shortcut>`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>\n<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">\n${itens.join('\n')}\n</shortcuts>\n`;
}

module.exports = function comAtalhos(config) {
  const pacote = config.android?.package;
  if (!pacote) throw new Error('atalhos: defina android.package no app.json');

  config = withStringsXml(config, (c) => {
    for (const a of ATALHOS) {
      c.modResults = AndroidConfig.Strings.setStringItem([{ $: { name: `atalho_${a.id}` }, _: a.rotulo }], c.modResults);
      c.modResults = AndroidConfig.Strings.setStringItem([{ $: { name: `atalho_${a.id}_longo` }, _: a.longo }], c.modResults);
    }
    return c;
  });

  config = withAndroidManifest(config, (c) => {
    const atividade = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
    atividade['meta-data'] = (atividade['meta-data'] ?? []).filter((m) => m.$['android:name'] !== 'android.app.shortcuts');
    atividade['meta-data'].push({ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/atalhos' } });
    return c;
  });

  config = withDangerousMod(config, [
    'android',
    (c) => {
      const res = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
      fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
      fs.writeFileSync(path.join(res, 'xml', 'atalhos.xml'), xmlAtalhos(pacote));
      for (const a of ATALHOS) fs.writeFileSync(path.join(res, 'drawable', `atalho_${a.id}.xml`), vetor(a.icone));
      return c;
    },
  ]);

  return config;
};
