package expo.modules.leitornotificacoes

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LeitorNotificacoesModule : Module() {
  private val contexto: Context
    get() = appContext.reactContext ?: throw IllegalStateException("Sem contexto do app")

  override fun definition() = ModuleDefinition {
    Name("LeitorNotificacoes")

    /** O usuário já liberou "Acesso a notificações" para o Merreca? */
    Function("temPermissao") {
      val ctx = contexto
      val habilitados = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners") ?: ""
      val nosso = ComponentName(ctx, OuvinteNotificacoes::class.java)
      habilitados.split(":").any { it == nosso.flattenToString() || it == nosso.flattenToShortString() }
    }

    /** Abre a tela do Android onde a pessoa liga ou desliga o acesso. */
    Function("abrirConfiguracao") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      contexto.startActivity(intent)
    }

    Function("estaAtivo") { Armazem.ativo(contexto) }

    Function("definirAtivo") { valor: Boolean ->
      Armazem.definirAtivo(contexto, valor)
      if (!valor) Armazem.limpar(contexto)
    }

    /** Fila em JSON: [{ id, pacote, banco, titulo, texto, quando }] */
    Function("pendentes") { Armazem.lerFila(contexto).toString() }

    Function("remover") { ids: List<String> -> Armazem.remover(contexto, ids) }

    Function("limpar") { Armazem.limpar(contexto) }

    Function("appsPermitidos") { Armazem.APPS_PERMITIDOS.values.toList() }
  }
}
