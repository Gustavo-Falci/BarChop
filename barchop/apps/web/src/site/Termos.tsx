import { DIAS_DE_TESTE } from "@barchop/formato";
import { ouAPreencher, vendedor } from "./controlador";
import { DocumentoLegal, SecaoLegal, type ItemDoSumario } from "./DocumentoLegal";

const SUMARIO: ItemDoSumario[] = [
  { id: "quem-somos", titulo: "Quem somos" },
  { id: "o-servico", titulo: "O serviço" },
  { id: "planos-e-cobranca", titulo: "Planos, cobrança e cancelamento" },
  { id: "planos-da-barbearia", titulo: "Planos que a barbearia vende" },
  { id: "sua-conta", titulo: "Sua conta e a da sua equipe" },
  { id: "dados-dos-clientes", titulo: "Os dados dos seus clientes" },
  { id: "o-que-e-de-quem", titulo: "O que é de quem" },
  { id: "uso-correto", titulo: "Uso correto" },
  { id: "disponibilidade", titulo: "Disponibilidade" },
  { id: "limites", titulo: "Limites da responsabilidade" },
  { id: "encerramento", titulo: "Encerramento" },
  { id: "mudancas", titulo: "Mudanças nestes termos" },
  { id: "foro", titulo: "Lei aplicável e foro" },
];

// Termos de uso do BarChop (onda 1s-b; cobrança na Onda 2, PR 6; os
// planos que a barbearia vende no marco 3, PR 12). Versão final em
// 12/2026, assumida pelo dono sem revisão de advogado: só fala do que o
// produto faz (o encerramento é o do comando `titular`, que recusa
// enquanto houver cobrança viva). As regras da cobrança são as que a
// Stripe e a API aplicam; os preços ficam em /precos, lidos de
// planos.ts, e não são escritos aqui.
export function Termos() {
  const { nome, cpf, email, foro } = vendedor();
  return (
    <DocumentoLegal titulo="Termos de uso" sumario={SUMARIO}>
      <SecaoLegal id="quem-somos" titulo="Quem somos">
        <p>
          O BarChop é um sistema de agendamento online para barbearias, oferecido por {ouAPreencher(nome)}, pessoa
          física, CPF {ouAPreencher(cpf)}. Contato: {email ? <a href={`mailto:${email}`}>{email}</a> : ouAPreencher(email)}
          . Ao criar uma barbearia ou usar o painel, você concorda com estes termos.
        </p>
        <p>
          Quem agenda ou assina um plano na página de uma barbearia é cliente dela: o que vale para essa pessoa
          está na <a href="/privacidade">política de privacidade</a> e no que ela combina com a barbearia.
        </p>
      </SecaoLegal>

      <SecaoLegal id="o-servico" titulo="O serviço">
        <p>
          A barbearia ganha uma página própria em que o cliente escolhe o serviço, o profissional e o
          horário, e um painel para a equipe cuidar da agenda. O cliente pode receber lembrete do
          horário por e-mail, com link para confirmar a presença ou cancelar. A barbearia também pode vender
          planos de assinatura aos clientes, pela página ou no balcão.
        </p>
      </SecaoLegal>

      <SecaoLegal id="planos-e-cobranca" titulo="Planos, cobrança e cancelamento">
        <ul>
          <li>Toda barbearia começa com {DIAS_DE_TESTE} dias de teste com tudo liberado, sem cartão.</li>
          <li>
            Os planos, o que cada um inclui e os preços estão na página de <a href="/precos">preços</a>. Quando um
            preço mudar, avisamos no painel com pelo menos 30 dias de antecedência, e o valor novo só vale a
            partir da renovação seguinte.
          </li>
          <li>
            O valor dos planos pagos depende de quantos profissionais atendem: o dono e os profissionais da
            equipe. A recepção não conta. Incluir um profissional com o plano pago cobra na hora o valor
            proporcional aos dias que faltam: no cartão, na hora da inclusão; no Pix, o profissional passa a valer
            depois do Pix da diferença. Tirar um profissional não devolve o período em curso: a próxima cobrança já
            vem com um a menos.
          </li>
          <li>
            O pagamento é no cartão de crédito, pela Stripe, que processa a cobrança, ou por Pix, na chave do
            BarChop, com o QR gerado no painel. O BarChop não vê nem guarda os dados do cartão. No Pix, o plano vale
            na hora do &quot;Já paguei&quot;, e o suporte confere o pagamento; se o Pix não for encontrado, a
            assinatura volta ao que era antes.
          </li>
          <li>
            No cartão, o plano se renova sozinho ao fim de cada período, mensal ou anual, com a cobrança adiantada
            do período seguinte, e quem assina durante o teste só é cobrado quando o teste acaba. No Pix, cada
            período é um Pix novo: avisamos 5 dias antes do fim, e o Pix pago durante o teste começa a valer quando
            o teste acaba.
          </li>
          <li>
            Subir de plano no meio do período: paga-se na hora só a diferença pelos dias que faltam. Descer de
            plano ou trocar o anual pelo mensal: a mudança vale no fim do período já pago.
          </li>
          <li>
            Você pode cancelar quando quiser, sem multa, em Faturas, no painel. O plano vale até o fim do período
            já pago, sem devolução proporcional do período em curso.
          </li>
          <li>
            Desistiu da primeira assinatura? Em até 7 dias da primeira cobrança, peça pelo e-mail de contato e o
            valor é devolvido (direito de arrependimento, art. 49 do Código de Defesa do Consumidor).
          </li>
          <li>
            Se a cobrança no cartão falhar, a Stripe tenta cobrar de novo nos dias seguintes, e o BarChop continua
            funcionando enquanto isso. Se ela não conseguir, a assinatura é cancelada.
          </li>
          <li>
            Sem plano pago (no fim do teste, depois de cancelar, quando a cobrança não passa ou quando o período do
            Pix acaba sem um Pix novo), a barbearia vai
            para o Grátis: nada é apagado, mas só 1 profissional aparece no link de agendamento.
          </li>
        </ul>
      </SecaoLegal>

      <SecaoLegal id="planos-da-barbearia" titulo="Planos que a barbearia vende">
        <ul>
          <li>
            A barbearia e os profissionais que o dono libera podem criar planos de assinatura para os clientes: o
            preço por ciclo, os serviços incluídos e quantas vezes cada um vale no ciclo. Os planos ficam no plano
            Completo do BarChop.
          </li>
          <li>
            O plano é um acordo entre quem vende e o cliente. O BarChop só oferece as ferramentas: mostra os planos
            na página, conta os usos no caixa e soma as mensalidades no acerto do dia.
          </li>
          <li>
            Para receber pela página, quem vende conecta a própria conta do Asaas, da Stripe ou da InfinitePay, uma
            por vez, colando a chave de API (na Stripe, uma chave restrita; na InfinitePay, a chave e a InfiniteTag
            da conta). O pagamento cai direto na conta de quem vende: o BarChop não recebe nem guarda esse dinheiro,
            e não cobra taxa sobre essas vendas. As tarifas, a conta e o cumprimento dos termos do Asaas, da Stripe
            ou da InfinitePay são de quem vende.
          </li>
          <li>
            Na InfinitePay, a assinatura não renova sozinha: a cada mensalidade, o BarChop cria um link de pagamento
            na conta de quem vende e manda ao cliente por e-mail, 3 dias antes do vencimento; o link também fica na
            área do cliente, e quem vende pode mandar pelo WhatsApp. Sem pagamento até o número de dias depois do
            vencimento que quem vende escolhe (de 3 a 30; 10, se não mudar), a assinatura é cancelada. A InfinitePay
            tem um valor mínimo por mensalidade, e o estorno é feito por quem vende, no app da InfinitePay.
          </li>
          <li>
            Cobrança, recibo, estorno e devolução da mensalidade são resolvidos entre quem vende e o cliente, pelo
            Asaas, pela Stripe, pela InfinitePay ou no balcão. O BarChop não responde por mensalidade não paga ou
            contestada.
          </li>
          <li>
            O cliente pode cancelar a assinatura a qualquer momento, pela área do cliente na página: o plano deixa
            de valer nos atendimentos, e a assinatura online para de ser cobrada no Asaas ou na Stripe; na
            InfinitePay, os links das próximas mensalidades param.
          </li>
          <li>
            Enquanto houver assinatura online viva, a conta de pagamento online não pode ser desconectada: antes, as assinaturas
            precisam ser canceladas, para que ninguém siga sendo cobrado sem o BarChop saber. Desativar um
            profissional cancela as assinaturas dos planos que essa pessoa vende.
          </li>
          <li>
            Se a barbearia sair do Completo, as assinaturas que já existem continuam e seguem contando no caixa, mas os
            planos saem da página e não aceitam assinante novo.
          </li>
        </ul>
      </SecaoLegal>

      <SecaoLegal id="sua-conta" titulo="Sua conta e a da sua equipe">
        <ul>
          <li>Quem cria a barbearia é o dono da conta e responde pelo uso que a equipe faz dela.</li>
          <li>Os dados informados no cadastro precisam ser verdadeiros, e o e-mail precisa ser seu.</li>
          <li>
            A equipe entra por convite do dono, cada pessoa com o próprio e-mail e a própria senha, e vê só o que o
            papel dela permite.
          </li>
          <li>A senha é pessoal. Se desconfiar que alguém a conhece, troque pelo painel.</li>
          <li>O endereço da página (o link da barbearia) é único e só muda com um pedido ao suporte.</li>
          <li>Só o dono vê e mexe na assinatura e nas faturas.</li>
        </ul>
      </SecaoLegal>

      <SecaoLegal id="dados-dos-clientes" titulo="Os dados dos seus clientes">
        <p>
          Nome, telefone, e-mail, histórico de agendamentos e assinaturas dos clientes da barbearia, e o CPF
          de quem assina um plano online pelo Asaas, pertencem à barbearia. O BarChop os guarda e trata só para o
          agendamento e os planos funcionarem, em nome da barbearia — os detalhes estão na{" "}
          <a href="/privacidade">política de privacidade</a>.
        </p>
        <p>
          A barbearia é responsável por usar esses dados de acordo com a LGPD: só para atender o
          cliente, e nunca para enviar o que ele não pediu.
        </p>
      </SecaoLegal>

      <SecaoLegal id="o-que-e-de-quem" titulo="O que é de quem">
        <p>
          O BarChop — o sistema, a marca e o visual — é de quem o oferece; usar o serviço não transfere nada disso.
          O que a barbearia publica (nome, logo, fotos, textos, serviços e preços) continua dela, e ela nos autoriza
          a guardar e mostrar esse conteúdo na página e no painel enquanto a conta existir. Quem publica responde
          por ter o direito de usar o que publica.
        </p>
      </SecaoLegal>

      <SecaoLegal id="uso-correto" titulo="Uso correto">
        <p>
          Não é permitido usar o BarChop para enviar mensagens em massa, publicar conteúdo ilegal na
          página da barbearia, tentar acessar a conta de outra barbearia ou atrapalhar o funcionamento
          do sistema. Nesses casos a conta pode ser suspensa, com aviso por e-mail ao dono, salvo quando a
          urgência não permitir esperar.
        </p>
      </SecaoLegal>

      <SecaoLegal id="disponibilidade" titulo="Disponibilidade">
        <p>
          Trabalhamos para o sistema ficar no ar o tempo todo, mas pode haver paradas para manutenção
          ou por falhas fora do nosso controle. Guardamos cópias de segurança diárias dos dados. O
          BarChop não responde por horários perdidos durante uma parada.
        </p>
      </SecaoLegal>

      <SecaoLegal id="limites" titulo="Limites da responsabilidade">
        <p>
          O BarChop é uma ferramenta: a agenda, o atendimento e o que a barbearia combina com os clientes são da
          barbearia. Não respondemos por lucros cessantes, clientes perdidos, nem por falhas de serviços de
          terceiros que não controlamos (os de pagamento, de e-mail, de internet e de telefonia). Quando houver
          responsabilidade nossa, ela fica limitada ao que a barbearia pagou ao BarChop nos doze meses anteriores
          ao fato.
        </p>
        <p>
          Nada nestes termos tira direito que o Código de Defesa do Consumidor garante a quem é consumidor: o que
          ele não permite limitar não fica limitado.
        </p>
      </SecaoLegal>

      <SecaoLegal id="encerramento" titulo="Encerramento">
        <p>
          O dono pode encerrar a conta da barbearia quando quiser, pedindo pelo e-mail de contato. Antes de
          apagar, as cobranças vivas precisam acabar: nós cancelamos a assinatura do BarChop, e quem vende cancela,
          no painel, as assinaturas online dos planos — enquanto houver alguma, não apagamos, para ninguém seguir
          sendo cobrado. Depois, apagamos a barbearia e tudo o que é dela — agenda, clientes, planos e fotos.
          Isso não tem volta.
        </p>
        <p>
          O que foi apagado ainda fica nas cópias de segurança até elas vencerem, em até 30 dias. Fica só o que a
          lei obrigar a guardar e a trilha de auditoria descrita na política de privacidade.
        </p>
      </SecaoLegal>

      <SecaoLegal id="mudancas" titulo="Mudanças nestes termos">
        <p>
          Quando estes termos mudarem, a data de vigência no topo muda junto e avisamos no painel. Usar
          o BarChop depois do aviso é concordar com a versão nova. Quem não concordar pode cancelar a
          qualquer momento, sem multa.
        </p>
      </SecaoLegal>

      <SecaoLegal id="foro" titulo="Lei aplicável e foro">
        <p>
          Estes termos seguem as leis do Brasil. Antes de qualquer coisa, escreva para o e-mail de contato: quase
          tudo se resolve por ali. Fica eleito o foro da comarca de {ouAPreencher(foro)}, ressalvado ao consumidor
          o direito de propor a ação no foro do domicílio do consumidor (art. 101, I, do Código de Defesa do
          Consumidor).
        </p>
      </SecaoLegal>
    </DocumentoLegal>
  );
}
