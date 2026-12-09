package expo.modules.leitornotificacoes

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Fila das notificações de banco capturadas, guardada na área privada do app
 * (SharedPreferences, sem backup: allowBackup=false). O app lê e apaga ao importar.
 */
object Armazem {
  private const val ARQUIVO = "merreca_leitor_notificacoes"
  private const val CHAVE_FILA = "fila"
  private const val CHAVE_ATIVO = "ativo"
  private const val CHAVE_VISTOS = "vistos"
  private const val JANELA_REPETICAO_MS = 3 * 60 * 1000L
  private const val MAXIMO = 60

  /**
   * Apps de banco e carteira cujas notificações podem ser lidas.
   * Notificação de qualquer outro app é ignorada na hora e nunca é guardada.
   */
  val APPS_PERMITIDOS: Map<String, String> = mapOf(
    "com.nu.production" to "Nubank",
    "com.samsung.android.spay" to "Samsung Wallet",
    "com.google.android.apps.walletnfcrel" to "Google Wallet",
    "br.com.intermedium" to "Inter",
    "com.itau" to "Itaú",
    "com.bradesco" to "Bradesco",
    "br.com.bradesco.next" to "Next",
    "com.santander.app" to "Santander",
    "br.com.bb.android" to "Banco do Brasil",
    "br.com.gabba.Caixa" to "Caixa",
    "com.c6bank.app" to "C6 Bank",
    "com.picpay" to "PicPay",
    "com.mercadopago.wallet" to "Mercado Pago",
    "br.com.uol.ps.myaccount" to "PagBank",
    "br.com.neon" to "Neon",
    // cartão de benefícios (VR/VA/mobilidade): compras por aproximação, inclusive pela Carteira do Google
    "br.com.flashapp" to "Flash",
  )

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE)

  fun ativo(ctx: Context): Boolean = prefs(ctx).getBoolean(CHAVE_ATIVO, true)

  fun definirAtivo(ctx: Context, valor: Boolean) {
    prefs(ctx).edit().putBoolean(CHAVE_ATIVO, valor).apply()
  }

  @Synchronized
  fun lerFila(ctx: Context): JSONArray =
    try {
      JSONArray(prefs(ctx).getString(CHAVE_FILA, "[]") ?: "[]")
    } catch (e: Exception) {
      JSONArray()
    }

  @Synchronized
  fun adicionar(ctx: Context, item: JSONObject) {
    val fila = lerFila(ctx)
    val id = item.optString("id")
    for (i in 0 until fila.length()) {
      if (fila.optJSONObject(i)?.optString("id") == id) return // a mesma notificação atualizada
    }
    fila.put(item)
    // guarda só as mais recentes
    val inicio = if (fila.length() > MAXIMO) fila.length() - MAXIMO else 0
    val nova = JSONArray()
    for (i in inicio until fila.length()) nova.put(fila.get(i))
    prefs(ctx).edit().putString(CHAVE_FILA, nova.toString()).apply()
  }

  /**
   * O mesmo aviso às vezes é publicado de novo (atualização da notificação).
   * Se o mesmo id apareceu há menos de 3 minutos, é repetição; compras de verdade
   * com o mesmo valor (metrô na ida e na volta) acontecem com horas de diferença.
   */
  @Synchronized
  fun jaVistoAgora(ctx: Context, id: String, agora: Long): Boolean {
    val vistos = try {
      JSONObject(prefs(ctx).getString(CHAVE_VISTOS, "{}") ?: "{}")
    } catch (e: Exception) {
      JSONObject()
    }
    val limpos = JSONObject()
    val chaves = vistos.keys()
    while (chaves.hasNext()) {
      val k = chaves.next()
      val t = vistos.optLong(k, 0L)
      if (agora - t < JANELA_REPETICAO_MS) limpos.put(k, t)
    }
    val repetido = limpos.has(id)
    limpos.put(id, agora)
    prefs(ctx).edit().putString(CHAVE_VISTOS, limpos.toString()).apply()
    return repetido
  }

  @Synchronized
  fun remover(ctx: Context, ids: List<String>) {
    val fila = lerFila(ctx)
    val nova = JSONArray()
    for (i in 0 until fila.length()) {
      val item = fila.optJSONObject(i) ?: continue
      if (!ids.contains(item.optString("id"))) nova.put(item)
    }
    prefs(ctx).edit().putString(CHAVE_FILA, nova.toString()).apply()
  }

  @Synchronized
  fun limpar(ctx: Context) {
    prefs(ctx).edit().remove(CHAVE_FILA).apply()
  }
}
