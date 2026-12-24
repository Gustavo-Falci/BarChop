import { ouAPreencher, vendedor } from "./controlador";
import { DocumentoLegal, SecaoLegal, type ItemDoSumario } from "./DocumentoLegal";

const SUMARIO: ItemDoSumario[] = [
  { id: "papeis", titulo: "Quem decide sobre cada dado" },
  { id: "dados-coletados", titulo: "Que dados coletamos" },
  { id: "para-que", titulo: "Para que usamos" },
  { id: "bases-legais", titulo: "Com que base legal" },
  { id: "quem-ajuda", titulo: "Quem nos ajuda a operar" },
  { id: "fora-do-brasil", titulo: "Dados fora do Brasil" },
  { id: "cookies", titulo: "Cookies e o que fica no seu navegador" },
  { id: "por-quanto-tempo", titulo: "Por quanto tempo guardamos" },
  { id: "seguranca", titulo: "Como protegemos" },
  { id: "seus-direitos", titulo: "Seus direitos" },
  { id: "contato", titulo: "Contato" },
];

// Política de privacidade do BarChop (onda 1s-b), pela LGPD. Versão
// final em 12/2026, assumida pelo dono sem revisão de advogado. O BarChop
// tem dois papéis: controlador dos dados da conta (dono e equipe) e
// operador dos dados dos clientes finais, que são da barbearia. Cada
// prazo e cada promessa daqui tem par no código: faxina diária (códigos,
// contadores), RETENCAO_DA_AUDITORIA_MS (2 anos), backups (14 dias na
// VM, 30 no bucket), comando `titular` (exportar, apagar = esvaziar,
// encerrar). A Cloudflare fica em "DNS only": não vê o tráfego. O
// Google Ads (12/2026) entra só com o aceite no aviso de cookies
// (src/site/AvisoDeCookies.tsx), no site e no /painel/cadastro.
export function Privacidade() {
  const { nome, cpf, email } = vendedor();
  return (
    <DocumentoLegal titulo="Política de privacidade" sumario={SUMARIO}>
      <SecaoLegal id="papeis" titulo="Quem decide sobre cada dado">
        <p>
          Para os dados de quem cria e usa o painel — o dono da barbearia e a equipe —, o BarChop (
          {ouAPreencher(nome)}) é o <strong>controlador</strong>: decide como esses dados são usados.
        </p>
        <p>
          Para os dados dos clientes da barbearia — quem agenda ou assina um plano —, a barbearia é a
          controladora e o BarChop é o <strong>operador</strong>: trata esses dados só em nome dela e
          para o agendamento e os planos funcionarem.
        </p>
      </SecaoLegal>

      <SecaoLegal id="dados-coletados" titulo="Que dados coletamos">
        <ul>
          <li>
            Da conta: nome, e-mail, telefone, senha (guardada só como hash) e o papel na equipe. De quem entra
            com o Google, no painel ou na página de uma barbearia, o nome e o e-mail vêm da conta Google, e guardamos também o identificador dela, para
            reconhecer a conta nas próximas entradas.
          </li>
          <li>
            Da barbearia: nome, endereço, contatos, horários, serviços, preços, fotos e as configurações
            do painel. As fotos são guardadas sem os dados escondidos no arquivo, como o local e o aparelho em que
            foram tiradas.
          </li>
          <li>
            Dos clientes da barbearia: nome, telefone, e-mail (quando informado) e os agendamentos, com os serviços e
            as observações. De quem cria uma conta na página da barbearia, também a senha, se a pessoa criar uma,
            guardada só como hash.
          </li>
          <li>
            Dos clientes que assinam um plano da barbearia: as assinaturas, as mensalidades recebidas e os usos de cada
            ciclo. De quem assina um plano online, também o CPF, quando quem vende recebe pelo Asaas, que o exige para
            cobrar; ele fica no cadastro do cliente naquela barbearia, e o CPF fica cifrado no banco. A Stripe e a
            InfinitePay não pedem o CPF.
          </li>
          <li>
            De quem vende planos online: a chave de API do Asaas, a chave restrita da Stripe ou a chave da
            InfinitePay, guardada cifrada. Ela não volta para a tela, que só mostra os últimos caracteres. Da
            InfinitePay, também a InfiniteTag, o nome da conta que aparece no pagamento.
          </li>
          <li>
            Da assinatura do BarChop: o plano, a situação da cobrança e as faturas. Os dados do cartão ficam com a Stripe: o
            BarChop não vê nem guarda os dados do cartão. Do Pix pago ao BarChop: o valor, o período, o identificador
            do QR e a conferência do suporte; não guardamos o comprovante, nem o nome ou o banco de quem pagou.
          </li>
          <li>
            Técnicos: endereço IP e registros de acesso, para segurança e para evitar abuso. As tentativas de entrar
            são contadas por conta, num resumo que não guarda o e-mail nem o telefone. O que o suporte faz e os
            pedidos feitos pela LGPD ficam numa trilha de auditoria, com data e IP.
          </li>
        </ul>
      </SecaoLegal>

      <SecaoLegal id="para-que" titulo="Para que usamos">
        <ul>
          <li>Fazer o agendamento funcionar: mostrar horários livres, marcar, remarcar e cancelar.</li>
          <li>
            Enviar e-mails do serviço: o código de verificação, o lembrete e as mudanças do horário, o convite para a
            equipe, o aviso de que os dados de acesso mudaram, o aviso de agenda cheia para a barbearia e os avisos
            da assinatura.
          </li>
          <li>
            Enviar um SMS com um código a quem cria a conta na página da barbearia com um telefone que já tem cadastro
            nela, para confirmar que o número é da pessoa antes de juntar o histórico.
          </li>
          <li>Cobrar a assinatura dos planos pagos e avisar o dono sobre ela.</li>
          <li>
            Fazer os planos que a barbearia vende funcionarem: criar e cancelar a cobrança na conta de quem vende,
            receber do Asaas, da Stripe ou da InfinitePay a situação dos pagamentos, mandar o link de cada
            mensalidade da InfinitePay e contar os usos no caixa.
          </li>
          <li>Proteger as contas e o sistema contra acesso indevido e uso abusivo.</li>
          <li>Contar as visitas da página inicial do site, só o total de cada dia.</li>
          <li>
            Saber quais anúncios do BarChop no Google trazem barbearias, só se você aceitar os cookies do Google Ads.
          </li>
          <li>Cumprir obrigações legais.</li>
        </ul>
        <p>Não vendemos dados e não usamos os dados dos clientes da barbearia para publicidade.</p>
      </SecaoLegal>

      <SecaoLegal id="bases-legais" titulo="Com que base legal">
        <p>Cada uso tem uma das bases do art. 7 da LGPD:</p>
        <ul>
          <li>
            Execução do contrato (art. 7, V): a conta, o painel, o agendamento, a cobrança da assinatura e os e-mails
            do serviço.
          </li>
          <li>Cumprimento de obrigação legal (art. 7, II): os registros de cobrança e o que a lei manda guardar.</li>
          <li>
            Exercício regular de direitos (art. 7, VI): guardar o necessário para nos defender num processo.
          </li>
          <li>
            Legítimo interesse (art. 7, IX): a segurança, o limite de tentativas, a trilha de auditoria e a contagem
            de visitas, sempre com o mínimo de dados.
          </li>
          <li>
            Consentimento (art. 7, I): os cookies do Google Ads no site e no cadastro, que você aceita ou recusa no
            aviso de cookies e pode retirar quando quiser.
          </li>
        </ul>
        <p>
          Nos dados dos clientes da barbearia, quem escolhe a base é a barbearia, que é a controladora — em geral,
          atender o agendamento ou o plano que o cliente pediu.
        </p>
      </SecaoLegal>

      <SecaoLegal id="quem-ajuda" titulo="Quem nos ajuda a operar">
        <ul>
          <li>
            Resend: envio dos e-mails (código de verificação, lembretes, avisos e o link de cada mensalidade dos planos
            pela InfinitePay).
          </li>
          <li>
            Comtele: envio do SMS com o código que confirma o telefone. Ela recebe o número e o texto da mensagem.
          </li>
          <li>Stripe: cobrança da assinatura do BarChop e os dados do cartão de quem assina um plano pago do BarChop.</li>
          <li>Oracle Cloud: hospedagem do sistema, do banco de dados, das fotos e das cópias de segurança.</li>
          <li>Cloudflare: endereço (DNS) do site.</li>
          <li>
            Google: o login com Google do painel e das páginas das barbearias, para quem escolhe entrar assim (o Google confirma quem é e nos passa o
            nome e o e-mail), e os anúncios do BarChop (Google Ads), com os cookies que você aceitar no aviso de
            cookies.
          </li>
        </ul>
        <p>Eles tratam os dados só para prestar esse serviço ao BarChop.</p>
        <p>
          Nos planos que a barbearia vende online, o Asaas, a Stripe ou a InfinitePay é o serviço de pagamento
          escolhido por quem vende, e não um fornecedor do BarChop. Quando um cliente assina, o BarChop envia para a
          conta de quem vende o que a cobrança pede: no Asaas, o nome, o CPF, o e-mail e o celular do cliente; na
          Stripe e na InfinitePay, o nome, o e-mail e o celular, sem o CPF. O pagamento é feito na página do
          serviço de pagamento: o BarChop não vê nem guarda os dados do cartão.
        </p>
      </SecaoLegal>

      <SecaoLegal id="fora-do-brasil" titulo="Dados fora do Brasil">
        <p>
          O sistema, o banco de dados, as fotos e as cópias de segurança ficam no Brasil, na Oracle Cloud em São
          Paulo. Dois fornecedores são empresas dos Estados Unidos e podem tratar dados lá: a Resend, que entrega os
          e-mails (o endereço e o texto da mensagem), e a Stripe, que cobra a assinatura do BarChop (o nome, o
          e-mail e o cartão de quem assina). Quando quem vende um plano recebe pela Stripe, o nome, o e-mail e o
          celular do cliente vão para a conta da Stripe de quem vende. Essas transferências são necessárias para
          cumprir o contrato (art. 33, IX, da LGPD) e seguem as garantias de proteção de dados que essas empresas
          oferecem. Se você aceitar os cookies do Google Ads, o Google, também dos Estados Unidos, recebe o que a
          tag dele lê no navegador (a página visitada, o clique no anúncio e se a barbearia foi criada), com base no
          seu consentimento (art. 33, VIII). Quem entra com o Google fala com o Google na página dele, e o
          BarChop só recebe de volta o nome, o e-mail e o identificador da conta. A Cloudflare só responde pelo endereço do
          site e não recebe o que você digita.
        </p>
      </SecaoLegal>

      <SecaoLegal id="cookies" titulo="Cookies e o que fica no seu navegador">
        <p>
          O BarChop usa cookies de sessão: um que mantém você conectado ao painel e um para cada barbearia em que
          você entrou na sua conta de cliente. Nenhum script da página consegue lê-los. O do painel dura até 7 dias, e o da conta de
          cliente, até 90; os dois são apagados quando você sai.
        </p>
        <p>
          No site do BarChop e na página de cadastro, os cookies do Google Ads entram só se você aceitar no aviso de
          cookies. Eles contam ao Google se você chegou por um anúncio e se criou a barbearia, para sabermos quais
          anúncios funcionam. Sua escolha fica guardada por 6 meses num cookie do BarChop, e você pode trocá-la
          quando quiser pelo link Cookies no rodapé do site. Nas páginas das barbearias e no painel não há cookie do
          Google. Sem pixel de rede social e sem ferramenta de análise de terceiros.
        </p>
        <p>
          No próprio navegador ficam preferências e rascunhos que não saem do seu aparelho: o tema claro ou escuro,
          a vista da agenda, as novidades já vistas, uma marca de que há sessão e, durante o agendamento, o nome, o
          telefone e o e-mail digitados, apagados quando o horário é marcado. Quem entra
          com o Google na página de uma barbearia tem também, só naquela aba, um código de segurança e o horário
          escolhido, apagados na volta do Google. Quem entra com o código do e-mail tem, também só naquela aba, o
          e-mail que espera o código, apagado quando a pessoa entra ou fecha a aba.
        </p>
        <p>
          A contagem de visitas da página inicial soma um ao total do dia, uma vez por visita, e não identifica
          quem visitou.
        </p>
      </SecaoLegal>

      <SecaoLegal id="por-quanto-tempo" titulo="Por quanto tempo guardamos">
        <ul>
          <li>
            A conta, a barbearia e os dados dos clientes: enquanto a conta da barbearia existir. No encerramento,
            apagamos a barbearia e tudo o que é dela.
          </li>
          <li>
            As cópias de segurança: são diárias, e cada uma é apagada em até 30 dias — com ela some o que já
            tinha sido apagado do sistema.
          </li>
          <li>
            A trilha de auditoria: 2 anos, mesmo depois do encerramento. Ela não guarda senha, código nem dado de
            cliente da barbearia.
          </li>
          <li>
            Os códigos de verificação valem poucos minutos e são apagados depois de usados ou vencidos. O resumo das
            tentativas de entrar é apagado quando a janela de contagem acaba.
          </li>
          <li>A chave do Asaas, da Stripe ou da InfinitePay é apagada quando quem vende desconecta a conta.</li>
          <li>O que a lei obrigar a guardar, como os registros de cobrança, fica pelo prazo da lei.</li>
        </ul>
      </SecaoLegal>

      <SecaoLegal id="seguranca" titulo="Como protegemos">
        <p>
          Todo o tráfego passa por HTTPS. Senhas ficam só como hash; o CPF e as chaves de pagamento, cifrados. As
          tentativas de entrar e de pedir código têm limite, e cada ação do
          suporte fica registrada na trilha de auditoria.
        </p>
        <p>
          Nenhum sistema é infalível. Se houver um incidente de segurança que possa trazer risco ou dano relevante,
          avisamos as pessoas afetadas e a ANPD, como manda a LGPD (art. 48).
        </p>
      </SecaoLegal>

      <SecaoLegal id="seus-direitos" titulo="Seus direitos">
        <p>
          Pela LGPD (art. 18), você pode pedir para confirmar se tratamos seus dados, acessá-los, corrigi-los,
          anonimizá-los ou apagá-los, levá-los para outro serviço e saber com quem os compartilhamos. Se você é
          cliente de uma barbearia, o pedido pode ir direto à barbearia — ou a nós, que encaminhamos.
        </p>
        <p>
          Para pedir, escreva para o e-mail de contato. Antes de entregar ou apagar qualquer dado, conferimos a
          identidade de quem pede, e respondemos em até 15 dias.
        </p>
        <p>
          Apagar o cadastro de um cliente da barbearia: o cadastro é esvaziado — saem o nome, o telefone, o e-mail,
          o CPF, a senha e as observações —, mas os horários e as mensalidades continuam na agenda e no caixa da
          barbearia, sem ligação com a pessoa. Uma assinatura online ativa precisa ser cancelada antes.
        </p>
        <p>
          Se achar que não atendemos bem o seu pedido, você pode reclamar à Autoridade Nacional de Proteção de
          Dados (ANPD).
        </p>
      </SecaoLegal>

      <SecaoLegal id="contato" titulo="Contato">
        <ul>
          <li>
            Responsável: {ouAPreencher(nome)}, pessoa física, CPF {ouAPreencher(cpf)}
          </li>
          <li>
            E-mail, também para o encarregado de dados (DPO):{" "}
            {email ? <a href={`mailto:${email}`}>{email}</a> : ouAPreencher(email)}
          </li>
        </ul>
      </SecaoLegal>
    </DocumentoLegal>
  );
}
