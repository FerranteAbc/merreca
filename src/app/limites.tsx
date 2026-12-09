import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comTransicao } from '../components/DepoisDaTransicao';
import { Limites } from '../components/planejar/Limites';
import { espaco } from '../tema';

/** Limites por categoria numa tela própria (aberta pelos Ajustes), com a transição normal da pilha. */
function TelaLimites() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={{ padding: espaco.md, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
      <Limites />
    </ScrollView>
  );
}

export default comTransicao(TelaLimites, { cabecalho: true });
