import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { obterAjustes } from '../db/banco';
import { AJUSTES_COPIADOS, useModo } from '../seguranca/modo';
import { conferirPin, esperaRestante, registrarAcesso, registrarErroDePin, tamanhosDePin, zerarTrava } from '../seguranca/pin';
import { espaco, useTema } from '../tema';
import { TecladoPin } from './TecladoPin';
import { copiarFotoParaDisfarce } from '../utils/fotoPerfil';
import { Logo } from './Logo';
import { Texto } from './Texto';
import { Botao, Icone } from './ui';
import { Avatar } from './Avatar';
import { abrirSessao, ouvirSessao, sessaoEncerrada } from '../seguranca/sessao';

const TEMPO_FORA_MS = 15_000; // volta a bloquear se ficar 15s fora do app

export async function biometriaDisponivel() {
  return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
}

export async function autenticar(mensagem = 'Desbloquear o Merreca') {
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: mensagem, cancelLabel: 'Cancelar' });
  return r.success;
}

/** Tela preta por cima do app pedindo digital/rosto/senha do celular, ou o PIN do app. */
export function Bloqueio() {
  const db = useSQLiteContext();
  const { c, bloqueio, nome } = useTema();
  const { disfarce, entrarDisfarce, sairDisfarce, consumirPulo } = useModo();
  // logo depois de trocar de banco (disfarce) não pede de novo
  const [travado, setTravado] = useState(() => bloqueio && !consumirPulo());
  const saiuEm = useRef<number | null>(null);
  const pedindo = useRef(false);
  const [tamanhos, setTamanhos] = useState<number[]>([]);
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState(0);
  const [espera, setEspera] = useState(0);
  const [temBio, setTemBio] = useState(false);
  const conferindo = useRef(false);
  const temPinRef = useRef(false);
  // depois de "Sair": a tela de entrar fica até a pessoa entrar de novo (mesmo sem bloqueio ligado)
  const [encerrada, setEncerrada] = useState(false);
  useEffect(() => {
    sessaoEncerrada(db).then(setEncerrada).catch(() => {});
    return ouvirSessao((fechada) => {
      setEncerrada(fechada);
      if (fechada) setTravado(true);
    });
  }, [db]);

  const liberar = useCallback(
    (comoReal: boolean) => {
      // no disfarce, a digital ou o PIN verdadeiro voltam para os dados reais
      if (comoReal && disfarce) sairDisfarce();
      else setTravado(false);
      setPin('');
      abrirSessao(db).catch(() => {});
    },
    [disfarce, sairDisfarce, db],
  );

  const desbloquear = useCallback(async () => {
    if (pedindo.current) return;
    pedindo.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Desbloquear o Merreca', cancelLabel: temPinRef.current ? 'Usar PIN' : 'Cancelar' });
      if (r.success) {
        await zerarTrava();
        await registrarAcesso('ok', 'biometria');
        liberar(true);
      } else if (r.error === 'lockout' || r.error === 'authentication_failed') {
        // o Android só devolve erro depois de várias digitais erradas (ou do bloqueio temporário)
        await registrarAcesso('falha', 'biometria');
      }
    } finally {
      pedindo.current = false;
    }
  }, [liberar]);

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

  const mostrar = (travado && bloqueio) || encerrada; // se o bloqueio for desligado, some na hora

  useEffect(() => {
    if (!mostrar) return;
    (async () => {
      const t = await tamanhosDePin();
      temPinRef.current = t.length > 0;
      setTamanhos(t);
      setEspera(await esperaRestante());
      const bio = await biometriaDisponivel();
      setTemBio(bio);
      // sem bloqueio ligado, a tela de entrar espera o toque em "Entrar"
      if (bio && bloqueio) desbloquear();
    })();
  }, [mostrar, desbloquear, bloqueio]);

  // contagem regressiva da espera depois de muitos erros
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((e) => Math.max(0, e - 1000)), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  async function digitar(novo: string) {
    if (conferindo.current || espera > 0) return;
    setPin(novo);
    if (!tamanhos.includes(novo.length)) return;
    conferindo.current = true;
    try {
      const r = await conferirPin(novo);
      if (r === 'app') {
        await zerarTrava();
        await registrarAcesso('ok', 'pin');
        liberar(true);
      } else if (r === 'disfarce') {
        await zerarTrava();
        await registrarAcesso('ok', 'disfarce');
        // a sessão "saída" termina aqui também (senão a tela de entrar ficaria por cima)
        await abrirSessao(db).catch(() => {});
        if (disfarce) {
          setTravado(false);
          setPin('');
        } else {
          const a = await obterAjustes(db);
          const copia: Record<string, string> = Object.fromEntries(AJUSTES_COPIADOS.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
          // a foto vai como cópia própria: apagar ou trocar no disfarce não mexe na foto verdadeira
          copia.fotoPerfil = (await copiarFotoParaDisfarce(a.fotoPerfil)) ?? '';
          entrarDisfarce(copia);
        }
      } else {
        // qualquer PIN errado conta (antes dava para testar o mais curto sem penalidade)
        await registrarAcesso('falha', 'pin');
        setEspera(await registrarErroDePin());
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setErro((e) => e + 1);
        setPin('');
      }
    } finally {
      conferindo.current = false;
    }
  }

  if (!mostrar) return null;
  const comPin = bloqueio && tamanhos.length > 0;
  return (
    // Modal: é uma janela própria, que fica por cima até das janelas que estavam abertas
    // (foto do comprovante, pagar fatura...). Um View comum ficaria por baixo delas.
    <Modal visible animationType="fade" transparent={false} statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>
    <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(250)} style={[StyleSheet.absoluteFill, estilos.fundo]}>
      {encerrada ? <Avatar tamanho={comPin ? 84 : 104} /> : <Logo tamanho={comPin ? 64 : 84} />}
      <View style={[estilos.cadeado, { backgroundColor: c.card }, encerrada && { marginLeft: comPin ? 74 : 88 }]}>
        <Icone nome="lock" size={16} color={c.destaque} />
      </View>
      <Texto variante="titulo" cor="#F4F5F2" style={{ marginTop: espaco.md }}>
        {encerrada ? `Bem-vindo de volta, ${nome.split(' ')[0]}` : `Olá, ${nome}`}
      </Texto>
      <Texto variante="corpo" cor="#9A9CA3" style={{ marginTop: 6, marginBottom: espaco.lg }}>
        {espera > 0 ? `Muitas tentativas. Tente em ${Math.ceil(espera / 1000)} s` : comPin ? 'Digite seu PIN' : bloqueio ? 'Seus dados estão protegidos.' : 'Seus lançamentos estão aqui, guardadinhos.'}
      </Texto>
      {comPin ? (
        <View style={{ width: '100%', paddingHorizontal: espaco.xl }}>
          <TecladoPin
            pin={pin}
            onChange={digitar}
            tamanho={Math.min(...tamanhos)}
            erro={erro}
            desativado={espera > 0}
            corTexto="#F4F5F2"
            corTecla="#1C1D21"
            corBolinha="#E8E9EC"
            extra={temBio ? { icone: 'fingerprint', rotulo: 'Usar digital', onPress: desbloquear } : undefined}
          />
        </View>
      ) : (
        <View style={{ width: '100%', paddingHorizontal: espaco.xl }}>
          {bloqueio ? (
            <Botao texto={encerrada ? 'Entrar' : 'Desbloquear'} icone="fingerprint" onPress={desbloquear} />
          ) : (
            <Botao texto="Entrar" icone="login" onPress={() => liberar(true)} />
          )}
        </View>
      )}
    </Animated.View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fundo: { backgroundColor: '#09090B', alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  cadeado: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: -18, marginLeft: 70 },
});
