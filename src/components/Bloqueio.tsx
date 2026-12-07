import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { espaco, useTema } from '../tema';
import { Logo } from './Logo';
import { Texto } from './Texto';
import { Botao, Icone } from './ui';

const TEMPO_FORA_MS = 15_000; // volta a bloquear se ficar 15s fora do app

export async function biometriaDisponivel() {
  return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
}

export async function autenticar(mensagem = 'Desbloquear o Merreca') {
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: mensagem, cancelLabel: 'Cancelar' });
  return r.success;
}

/** Tela preta por cima do app pedindo digital/rosto/senha do celular. */
export function Bloqueio() {
  const { c, bloqueio, nome } = useTema();
  const [travado, setTravado] = useState(bloqueio);
  const saiuEm = useRef<number | null>(null);
  const pedindo = useRef(false);

  const desbloquear = useCallback(async () => {
    if (pedindo.current) return;
    pedindo.current = true;
    try {
      if (await autenticar()) setTravado(false);
    } finally {
      pedindo.current = false;
    }
  }, []);

  // trava de novo quando o app volta do segundo plano depois de um tempo
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') saiuEm.current = Date.now();
      if (estado === 'active' && bloqueio && saiuEm.current && Date.now() - saiuEm.current > TEMPO_FORA_MS) {
        setTravado(true);
      }
    });
    return () => sub.remove();
  }, [bloqueio]);

  const mostrar = travado && bloqueio; // se o bloqueio for desligado, some na hora

  useEffect(() => {
    if (mostrar) desbloquear();
  }, [mostrar, desbloquear]);

  if (!mostrar) return null;
  return (
    <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(250)} style={[StyleSheet.absoluteFill, estilos.fundo]}>
      <Logo tamanho={84} />
      <View style={[estilos.cadeado, { backgroundColor: c.card }]}>
        <Icone nome="lock" size={16} color={c.destaque} />
      </View>
      <Texto variante="titulo" cor="#F4F5F2" style={{ marginTop: espaco.lg }}>
        Olá, {nome}
      </Texto>
      <Texto variante="corpo" cor="#9A9CA3" style={{ marginTop: 6 }}>
        Seus dados estão protegidos.
      </Texto>
      <View style={{ width: '100%', paddingHorizontal: espaco.xl, marginTop: espaco.xl }}>
        <Botao texto="Desbloquear" icone="fingerprint" onPress={desbloquear} />
      </View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  fundo: { backgroundColor: '#09090B', alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  cadeado: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: -18, marginLeft: 70 },
});
