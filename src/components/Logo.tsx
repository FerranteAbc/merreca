import { Image } from 'react-native';

const ICONE = require('../../assets/logo-icone.png');
const MARCA = require('../../assets/logo-marca.png'); // moeda + "merreca", fundo transparente
const PROPORCAO_MARCA = 1030 / 260;

/** Marca do app. Com nome: a moeda com "merreca". Sem nome: o ícone do app. */
export function Logo({ tamanho = 64, comNome = false }: { tamanho?: number; comNome?: boolean }) {
  if (comNome) {
    return <Image source={MARCA} style={{ height: tamanho, width: tamanho * PROPORCAO_MARCA }} resizeMode="contain" accessibilityLabel="merreca" />;
  }
  return <Image source={ICONE} style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.23 }} accessibilityIgnoresInvertColors />;
}
