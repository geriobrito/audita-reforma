import { CALCULATOR_HASH } from "../use-view";
import { ISSUES_NEW_URL } from "./SiteHeader";

export function FaqSection() {
  return (
    <section id="faq" className="content-section" aria-labelledby="faq-heading">
      <div className="content-section__header">
        <p className="content-section__eyebrow">DÚVIDAS FREQUENTES</p>
        <h2 id="faq-heading" className="content-section__title">
          Perguntas frequentes
        </h2>
      </div>

      <div className="faq-list">
        <details className="faq-item">
          <summary className="faq-item__question">
            Meus XMLs são enviados para algum servidor?
          </summary>
          <div className="faq-item__answer">
            <p>
              Não. Todo o processamento ocorre dentro do seu navegador. Nenhum arquivo XML, chave de
              acesso, CNPJ, razão social ou resultado sai do seu computador. O mesmo vale para o que você
              digita na calculadora e responde em &ldquo;Confirmar informações&rdquo;: nada disso é
              gravado. Em produção, a página aplica a política{" "}
              <code>connect-src &apos;none&apos;</code>, que impede tecnicamente o navegador de
              fazer qualquer envio de rede.
            </p>
          </div>
        </details>

        <details className="faq-item">
          <summary className="faq-item__question">
            Quais documentos fiscais a ferramenta cobre hoje e o que ainda não cobre?
          </summary>
          <div className="faq-item__answer">
            <p>
              A ferramenta confere <strong>NF-e (modelo 55)</strong>, com os grupos{" "}
              <code>det/imposto/IBSCBS</code>, <code>gIBSCBS</code>, <code>ide/gCompraGov</code>,{" "}
              <code>gCredPresOper</code> e <code>total/IBSCBSTot</code> pelas regras CR001 a
              CR007.
            </p>
            <p>
              Confere também <strong>NFS-e do padrão nacional</strong> (leiautes 1.01 e 1.02), pelas
              regras CR101 a CR109, quando o prestador é do regime regular e a competência vai até
              31/12/2026. Nota do Simples Nacional, de MEI, de compra governamental, com imóvel, avulsa,
              transcrita de prefeitura ou com competência de 2027 em diante sai como &ldquo;Não
              conferida&rdquo;, com o motivo.
            </p>
            <p>
              Na NFS-e, a ligação entre a NBS e o <code>cClassTrib</code> só é conferida em dois
              códigos: 200029 (saúde) e 200041 (educação desportiva). O resultado é um aviso, porque a
              nota não mostra qual dos dois códigos está errado. A ferramenta não diz qual{" "}
              <code>cClassTrib</code> um serviço deveria usar.
            </p>
            <p>
              Ainda não cobre NFC-e (modelo 65), NFS-e em formato próprio de prefeitura, CT-e nem o recálculo automático de regimes
              específicos como tributação monofásica (<code>gIBSCBSMono</code>), tributação regular
              complementar (<code>gTribRegular</code>), transferência/ajuste de crédito ou regimes
              ALC/ZFM.
            </p>
            <p>
              Na NF-e do <strong>Simples Nacional</strong>, confere se os grupos combinam com o regime
              declarado na nota e se o total bate com a soma dos itens. O percentual e o valor de IBS e
              CBS no Simples (<code>gTribSN</code>) não são recalculados, porque dependem da receita
              dos últimos 12 meses, que a nota não traz. Por isso, a nota com esse grupo nunca sai como &ldquo;OK&rdquo;.
            </p>
          </div>
        </details>

        <details className="faq-item">
          <summary className="faq-item__question">
            Qual é a diferença entre &ldquo;Aviso&rdquo; e &ldquo;Não conferido&rdquo;?
          </summary>
          <div className="faq-item__answer">
            <p>
              <strong>Aviso</strong> é algo na nota que contraria uma orientação oficial ou não
              combina com outro dado dela, mas a fonte não basta para dizer que é erro.{" "}
              <strong>Não conferido</strong> é o que a ferramenta não conseguiu conferir, por falta
              de dado ou de fonte oficial: não diz nada contra a nota. Nenhum dos dois conta como
              divergência nem entra no impacto em reais, e o detalhe da nota os mostra em listas
              separadas.
            </p>
            <p>
              A nota sem divergência que só tem avisos recebe o título &ldquo;Nota com aviso&rdquo; e,
              na lista, o selo &ldquo;COM AVISO&rdquo;. Se há também item não conferido, o título é
              &ldquo;Nota não conferida&rdquo;, e o selo, &ldquo;NÃO CONFERIDO&rdquo;. No resumo e no
              filtro da lista, as duas entram em &ldquo;Não conferidas&rdquo;. Nos arquivos
              exportados, a coluna <code>natureza</code> (CSV) e o campo <code>kind</code> (JSON) separam
              o que tem o código <code>NOT_CHECKED</code>.
            </p>
            <p>
              <strong>Exemplos de aviso.</strong> É o caso do grupo <code>IBSCBS</code> em nota de
              ajuste, do CST ou <code>cClassTrib</code> fora de vigência, de totais que nenhuma regra de
              validação compara com os itens (<code>vBCIBSCBS</code> e <code>vCredPresCondSus</code>) e,
              na NFS-e, do total da nota (<code>vTotNF</code>) diferente do valor líquido e da NBS que
              não combina com o <code>cClassTrib</code> (CR109). Alíquota diferente da prevista é erro
              em nota de 2026 e, na CBS, também de 01/03 a 31/12/2027. É aviso no IBS a partir de 2027
              e na nota de 2026 com a alíquota de 2027, porque a NT 2025.002 v1.62 manda aceitar as dos
              dois anos até 28/02/2027. Também é aviso com <code>cClassTrib</code> sem alíquota padrão na
              tabela oficial, como os de serviços financeiros na NFS-e.
            </p>
            <p>
              Também é aviso a divergência nos grupos, nos códigos, no cálculo ou nos totais de NF-e
              anterior a 01/01/2026. Segundo a NT 2025.002, o preenchimento do IBS e da CBS era
              facultativo e sem valor jurídico para os novos tributos. O mesmo vale para a nota sem data
              de emissão válida.
            </p>
            <p>
              <strong>Exemplos de não conferido.</strong> Grupo especial ainda fora do recálculo, como
              a tributação monofásica; crédito presumido com código fora da tabela; falta do grupo de
              IBS/CBS sem que se possa confirmar se ele era exigido, como em devoluções, combustíveis
              e notas de emitente com CPF;
              devolução de tributo (<code>gDevTrib</code>) em nota anterior à proibição; data de emissão
              inválida; e tags que o esquema oficial não prevê. O percentual de diferimento (
              <code>pDif</code>) não está nas tabelas oficiais, e a redução da base (
              <code>gRedBC</code>) depende da nota de aquisição do bem. Na NFS-e, há a NBS que não pôde
              ser comparada com o <code>cClassTrib</code>, porque a lei não informa a de parte dos
              serviços ou porque as fontes oficiais divergem. Confira esses pontos à parte.
            </p>
            <p>
              &ldquo;Não conferido&rdquo; é esperado nas notas tributadas de janeiro e fevereiro de 2027 (veja a
              próxima pergunta) e nas notas tributadas a partir de 2028, porque a alíquota da CBS
              desse ano ainda não foi publicada. Também é esperado nas compras de consórcio público e
              do Comitê Gestor do IBS a partir de 2027, em que a lei e a Nota Técnica indicam
              alíquotas diferentes. As demais regras continuam valendo.
            </p>
          </div>
        </details>

        <details className="faq-item">
          <summary className="faq-item__question">
            Posso informar o que o XML não traz?
          </summary>
          <div className="faq-item__answer">
            <p>
              Sim. Quando a conferência depende de um dado que falta na nota, aparece o painel{" "}
              <strong>Confirmar informações</strong>, entre o resumo e a lista. As perguntas são sobre
              o regime do emitente, a DeRE, a plataforma digital e o PIS e a Cofins. Elas fazem
              diferença principalmente na NFS-e com competência de outubro a dezembro de 2026.
            </p>
            <p>
              <strong>O que a resposta muda.</strong> Só o que sairia como não conferido: ela pode
              revelar uma divergência, mas nunca retira um erro. Se contradiz a nota, vale a nota, e o
              detalhe traz um aviso. Sem resposta, ou com &ldquo;Não sei&rdquo;, nada muda. Você pode
              desfazer uma resposta ou todas, e o resultado volta a ser o original.
            </p>
            <p>
              <strong>Como aparece.</strong> A nota ganha o selo &ldquo;Confirmado por você&rdquo; no
              detalhe e na impressão, porque a informação é sua, e não da nota. A resposta também
              entra no CSV e no JSON que você baixar.
            </p>
            <p>
              <strong>Privacidade.</strong> As respostas ficam só na memória da página e somem ao
              recarregar ou limpar o lote. Na linha de comando (CLI), as mesmas respostas vêm de um
              arquivo, com a opção <code>--contexto</code>.
            </p>
          </div>
        </details>

        <details className="faq-item">
          <summary className="faq-item__question">
            Por que a base de cálculo da NFS-e aparece como não conferida?
          </summary>
          <div className="faq-item__answer">
            <p>
              Em 2026, a base do IBS e da CBS é o valor do serviço menos o desconto incondicional, o
              ISS, o PIS e a COFINS. A ferramenta só confere essa conta quando a nota traz todos esses
              valores sem dúvida. Se há dedução, repasse ou reembolso, se o PIS e a COFINS não foram
              informados ou se aparecem como retidos, a base sai como não conferida. Nesse caso, o IBS e a
              CBS são recalculados sobre a base informada.
            </p>
          </div>
        </details>

        <details className="faq-item">
          <summary className="faq-item__question">
            Como ficam as notas de janeiro e fevereiro de 2027?
          </summary>
          <div className="faq-item__answer">
            <p>
              Esta resposta vale para a NF-e; a NFS-e com competência de 2027 ainda não é conferida. O
              calendário de 2027 está em discussão no STF, nas ADIs 8.053 e 8.071. O acordo
              homologado em 21/12/2026 adia o início da cobrança para 01/03/2027, mas ainda depende
              de referendo do plenário.
            </p>
            <p>
              O Comunicado Conjunto RFB/CGIBS de 23/12/2026 orienta destacar, desde 01/01/2027, 10,4%
              de CBS e 0,1% de IBS, aplicando eventuais redutores. Também diz que o cronograma está
              mantido, inclusive para os documentos obrigatórios a partir dessa data, e que o destaque
              segue como teste até 28/02/2027, sem cobrança. O comunicado orienta, mas não cria
              obrigação, e a alíquota ainda aguarda ato da Receita Federal e do CGIBS. A NT 2025.002
              v1.62 manda aceitar até 28/02/2027 tanto as alíquotas de 2026 quanto as de 2027.
            </p>
            <p>
              Por isso, nas notas desse bimestre a alíquota não é comparada, e a nota tributada sai
              como &ldquo;Não conferida&rdquo;. A falta do grupo de IBS/CBS na importação e a do
              grupo da tributação monofásica saem como não conferido, e não erro. As demais conferências
              continuam. Este texto é provisório e será atualizado quando houver decisão.
            </p>
            <p>
              A partir de 01/03/2027, a ferramenta compara a CBS com 10,4%: a alíquota de referência
              de 10,5%, fixada na Resolução do Senado Federal nº 61/2026, menos 0,1 ponto percentual
              (LC 214/2025, art. 347). O IBS é comparado com 0,05% estadual e 0,05% municipal.
            </p>
          </div>
        </details>

        <details className="faq-item">
          <summary className="faq-item__question">Como funciona a Calculadora IBS/CBS?</summary>
          <div className="faq-item__answer">
            <p>
              A <a href={CALCULATOR_HASH}>calculadora</a> simula o IBS e a CBS de uma operação sem
              precisar do XML. Você informa a data, o regime, o <code>cClassTrib</code>, o valor da
              operação e, se houver, os valores fora da base, como ICMS, ISS, PIS, Cofins, IPI e
              desconto incondicional. O resultado mostra a base, a alíquota, a redução, a alíquota
              efetiva, o valor de cada tributo e as fontes.
            </p>
            <p>
              <strong>É uma simulação.</strong> Não substitui a nota fiscal, a apuração nem a
              calculadora oficial da Receita Federal, e não diz se o <code>cClassTrib</code> escolhido
              serve ao seu produto ou serviço.
            </p>
            <p>
              <strong>Datas.</strong> Calcula operações de 2026 e 2027. Janeiro e fevereiro de 2027
              saem como estimativa, porque o calendário está em discussão no STF. De 2028 em diante
              ainda não há alíquota oficial da CBS.
            </p>
            <p>
              <strong>Simples Nacional e MEI.</strong> No Simples, o percentual depende da receita dos
              últimos 12 meses, então a calculadora só explica o que falta. A exceção é quem optou por
              IBS e CBS no regime regular, calculado desde 2027. O MEI paga valor fixo mensal.
            </p>
            <p>
              <strong>Não calculado.</strong> Combustíveis, alíquota fixa de imóveis, diferimento,
              suspensão e outros códigos sem alíquota clara nas fontes oficiais saem sem valor, com o
              motivo.
            </p>
            <p>
              <strong>Diferença de R$ 0,01.</strong> Quando a conta termina exatamente em meio centavo,
              a calculadora arredonda como a da Receita Federal, e a conferência de XML arredonda para
              cima. Essa diferença não gera erro na nota.
            </p>
          </div>
        </details>

        <details className="faq-item">
          <summary className="faq-item__question">
            Por que arquivos .zip são recusados nesta versão?
          </summary>
          <div className="faq-item__answer">
            <p>
              Arquivos compactados exigem controles específicos contra ataques de descompactação (
              <em>zip bomb</em> e <em>zip slip</em>). Para manter a segurança simples e auditável
              nesta etapa, arquivos <code>.zip</code> são recusados sem serem abertos. Basta
              descompactar os XMLs em uma pasta local e usar o botão{" "}
              <strong>Selecionar pasta</strong> ou arrastar a pasta diretamente para a página.
            </p>
          </div>
        </details>

        <details className="faq-item">
          <summary className="faq-item__question">
            Como peço uma regra nova ou reporto uma divergência errada?
          </summary>
          <div className="faq-item__answer">
            <p>
              Abra uma issue na{" "}
              <a href={ISSUES_NEW_URL} target="_blank" rel="noopener noreferrer">
                página de Issues do GitHub
              </a>{" "}
              informando a regra (<code>CRxxx</code>), o comportamento esperado segundo a legislação
              ou Nota Técnica e um exemplo mínimo <strong>sintético</strong>.{" "}
              <strong>Nunca anexe XML real de cliente</strong> em issues públicas.
            </p>
          </div>
        </details>
      </div>
    </section>
  );
}
