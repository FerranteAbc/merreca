import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { autenticar, biometriaDisponivel } from '../components/Bloqueio';
import { Opcao, Secao } from '../components/Opcao';
import { TecladoPin } from '../components/TecladoPin';
import { Texto } from '../components/Texto';
import { mostrarToast } from '../components/Toast';
import { Botao, Card, Icone } from '../components/ui';
import { useModo } from '../seguranca/modo';
import { definirPin, limparAcessos, listarAcessos, removerPin, temPin, type Acesso, type TipoPin } from '../seguranca/pin';
import { espaco, raio, useTema } from '../tema';

import { comTransicao } from '../components/DepoisDaTransicao';
import { avisar } from '../components/Aviso';
const ROTULO_METODO: Record<Acesso['m'], string> = {
  biometria: 'Digital / rosto',
  pin: 'PIN do app',
  disfarce: 'PIN de disfarce',
  'bloqueio-biometria': 'Digital / rosto',
};

function quando(t: number) {
  const d = new Date(t);
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

/** Janela para criar um PIN: digita e confirma. */
function CriarPin({ tipo, onFechar }: { tipo: TipoPin | null; onFechar: (salvou: boolean) => void }) {
  const { c } = useTema();
  const [primeiro, setPrimeiro] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState(0);
  const [msg, setMsg] = useState('');

  const fechar = (salvou: boolean) => {
    setPrimeiro(null);
    setPin('');
    setMsg('');
    onFechar(salvou);
  };

  async function continuar() {
    if (primeiro === null) {
      setPrimeiro(pin);
      setPin('');
      setMsg('');
      return;
    }
    if (pin !== primeiro) {
      setErro((e) => e + 1);
      setMsg('Os PINs não batem. Digite de novo.');
      setPrimeiro(null);
      setPin('');
      return;
    }
    try {
      await definirPin(tipo!, pin);
      mostrarToast(tipo === 'app' ? 'PIN do app salvo' : 'PIN de disfarce salvo');
      fechar(true);
    } catch (e) {
      setErro((x) => x + 1);
      setMsg((e as Error).message);
      setPrimeiro(null);
      setPin('');
    }
  }

  return (
    <Modal visible={tipo !== null} animationType="slide" onRequestClose={() => fechar(false)} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.fundo, padding: espaco.lg, paddingTop: 70, alignItems: 'center' }}>
        <Texto variante="titulo" style={{ textAlign: 'center' }}>
          {primeiro === null ? (tipo === 'app' ? 'Crie o PIN do app' : 'Crie o PIN de disfarce') : 'Confirme o PIN'}
        </Texto>
        <Texto variante="corpo" sec style={{ textAlign: 'center', marginTop: 8, marginBottom: espaco.xl, minHeight: 44 }}>
          {msg || (primeiro === null ? 'De 4 a 6 números. Evite datas e sequências como 1234.' : 'Digite o mesmo PIN mais uma vez.')}
        </Texto>
        <TecladoPin pin={pin} onChange={setPin} tamanho={primeiro?.length ?? 4} erro={erro} corTexto={c.texto} corTecla={c.card} corBolinha={c.texto} />
        <View style={{ width: '100%', maxWidth: 300, marginTop: espaco.md }}>
          <Botao texto={primeiro === null ? 'Continuar' : 'Salvar PIN'} desativado={pin.length < 4} onPress={continuar} />
          <Botao texto="Cancelar" variante="secundario" onPress={() => fechar(false)} />
        </View>
      </View>
    </Modal>
  );
}

function TelaSeguranca() {
  const { c, bloqueio } = useTema();
  const { disfarce } = useModo();
  const insets = useSafeAreaInsets();
  const [pinApp, setPinApp] = useState(false);
  const [pinDisfarce, setPinDisfarce] = useState(false);
  const [acessos, setAcessos] = useState<Acesso[]>([]);
  const [criando, setCriando] = useState<TipoPin | null>(null);

  const carregar = useCallback(async () => {
    setPinApp(await temPin('app'));
    setPinDisfarce(await temPin('disfarce'));
    // no modo disfarce o registro não aparece (mostraria que existe outro PIN)
    setAcessos(disfarce ? [] : await listarAcessos());
  }, [disfarce]);
  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar]),
  );

  /** Toda mudança de segurança pede a digital/senha do celular antes. */
  async function confirmar(motivo: string) {
    if (!(await biometriaDisponivel())) {
      mostrarToast('Cadastre digital ou senha no celular primeiro', 'erro');
      return false;
    }
    return autenticar(motivo);
  }

  async function criar(tipo: TipoPin) {
    if (await confirmar('Confirme para mudar o PIN')) setCriando(tipo);
  }

  function remover(tipo: TipoPin) {
    avisar(
      tipo === 'app' ? 'Remover PIN do app?' : 'Remover PIN de disfarce?',
      tipo === 'app' ? 'O desbloqueio volta a ser só pela digital ou senha do celular. O PIN de disfarce também é removido.' : undefined,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: async () => {
            if (!(await confirmar('Confirme para remover o PIN'))) return;
            await removerPin(tipo);
            mostrarToast('PIN removido');
            carregar();
          },
        },
      ],
    );
  }

  const falhas = acessos.filter((a) => a.r === 'falha').length;

  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 40 }}>
      {!bloqueio && (
        <Animated.View entering={FadeIn} style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: raio.md, backgroundColor: c.alerta + '22', marginBottom: espaco.sm }}>
          <Icone nome="information-outline" size={20} color={c.alerta} />
          <Texto variante="rotulo" cor={c.texto} style={{ flex: 1 }}>
            O bloqueio do app está desligado. Ligue em Ajustes › Segurança para o PIN valer.
          </Texto>
        </Animated.View>
      )}

      {disfarce ? (
        // no disfarce, nada aqui pode mostrar que existe outro PIN nem permitir trocar o verdadeiro
        <Card>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icone nome="dialpad" size={22} color={c.texto} />
            <Texto variante="corpo" style={{ flex: 1 }}>
              PIN do app ativo.
            </Texto>
          </View>
        </Card>
      ) : (
        <>
        <Secao titulo="PIN do app" />
        {pinApp ? (
          <>
            <Opcao icone="dialpad" texto="Trocar PIN do app" detalhe="Pedido na tela de bloqueio, junto com a digital" onPress={() => criar('app')} />
            <Opcao icone="lock-remove-outline" texto="Remover PIN do app" perigo onPress={() => remover('app')} />
          </>
        ) : (
          <Opcao icone="dialpad" texto="Criar PIN do app" detalhe="Para desbloquear sem a digital (de 4 a 6 números)" onPress={() => criar('app')} />
        )}

        <Secao titulo="PIN de disfarce" />
        <Card>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Icone nome="incognito" size={22} color={c.texto} />
            <Texto variante="corpo" style={{ flex: 1, lineHeight: 21 }}>
              Se alguém te obrigar a abrir o app, digite o PIN de disfarce: ele abre um Merreca vazio, sem nenhum dos seus lançamentos. Seus dados continuam guardados e voltam com o PIN verdadeiro ou a digital.
            </Texto>
          </View>
        </Card>
        {pinDisfarce ? (
          <>
            <Opcao icone="incognito" texto="Trocar PIN de disfarce" onPress={() => criar('disfarce')} />
            <Opcao icone="incognito-off" texto="Remover PIN de disfarce" perigo onPress={() => remover('disfarce')} />
          </>
        ) : (
          <Opcao
            icone="incognito"
            texto="Criar PIN de disfarce"
            detalhe={pinApp ? 'Precisa ser diferente do PIN do app' : 'Crie o PIN do app primeiro'}
            onPress={pinApp ? () => criar('disfarce') : undefined}
          />
        )}
        </>
      )}

      <Secao titulo="Registro de acessos" />
      <Card>
        {acessos.length === 0 ? (
          <Texto variante="corpo" sec>
            Nenhum desbloqueio registrado ainda.
          </Texto>
        ) : (
          <>
            <Texto variante="rotulo" style={{ marginBottom: espaco.sm }}>
              Últimos {acessos.length} desbloqueios · {falhas} {falhas === 1 ? 'tentativa errada' : 'tentativas erradas'}
            </Texto>
            {acessos.map((a, i) => (
              <Animated.View key={a.t + ':' + i} entering={FadeInDown.delay(Math.min(i, 10) * 30).duration(250)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.borda }}>
                <Icone nome={a.r === 'ok' ? 'check-circle-outline' : 'alert-circle-outline'} size={22} color={a.r === 'ok' ? c.renda : c.despesa} />
                <View style={{ flex: 1 }}>
                  <Texto variante="forte">{a.r === 'ok' ? 'Desbloqueado' : 'Tentativa errada'}</Texto>
                  <Texto variante="legenda">
                    {ROTULO_METODO[a.m]} · {quando(a.t)}
                  </Texto>
                </View>
              </Animated.View>
            ))}
          </>
        )}
      </Card>
      {acessos.length > 0 && (
        <Opcao
          icone="delete-sweep-outline"
          texto="Limpar registro"
          onPress={async () => {
            if (!(await confirmar('Confirme para limpar o registro'))) return;
            await limparAcessos();
            carregar();
          }}
        />
      )}
      <Texto variante="legenda" style={{ marginTop: espaco.sm, textAlign: 'center' }}>
        O PIN é guardado só como hash (scrypt) no Keystore do Android. Depois de 5 erros seguidos, o app faz esperar antes de tentar de novo.
      </Texto>

      <CriarPin
        tipo={criando}
        onFechar={() => {
          setCriando(null);
          carregar();
        }}
      />
    </ScrollView>
  );
}

export default comTransicao(TelaSeguranca, { cabecalho: true });
