import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import type { DadosCertificado } from "./certificados";

export type ConteudoCertificado = {
  nomeParticipante: string;
  instituicao: string | null;
  nomeEvento: string;
  periodo: string;
  cargaHoraria: string;
  local: string | null;
  responsavel: string | null;
  presenca: string;
  codigo: string;
};

const LARGURA_PAGINA = 842;
const ALTURA_PAGINA = 595;
const MARGEM = 56;
const LARGURA_UTIL = LARGURA_PAGINA - MARGEM * 2;

const COR_TEXTO = rgb(0.1, 0.15, 0.2);
const COR_SECUNDARIA = rgb(0.36, 0.41, 0.47);
const COR_LINHA = rgb(0.68, 0.73, 0.78);
const COR_DESTAQUE = rgb(0.1, 0.28, 0.42);

function formatarData(data: string): string {
  const valor = new Date(`${data}T00:00:00Z`);

  if (Number.isNaN(valor.getTime())) {
    return data;
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "UTC",
  }).format(valor);
}

function formatarDataHora(data: string): string {
  const valor = new Date(data);

  if (Number.isNaN(valor.getTime())) {
    return data;
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(valor);
}

function formatarPeriodo(dataInicio: string, dataFim: string | null): string {
  if (!dataFim || dataFim === dataInicio) {
    return formatarData(dataInicio);
  }

  return `${formatarData(dataInicio)} a ${formatarData(dataFim)}`;
}

export function montarConteudoCertificado(
  dados: DadosCertificado,
): ConteudoCertificado {
  if (!dados.presente) {
    throw new Error("A presença do participante não está registrada.");
  }

  if (!dados.presenteEm) {
    throw new Error("A data da presença não está registrada.");
  }

  if (!dados.codigoCertificado) {
    throw new Error("O código do certificado não está disponível.");
  }

  return {
    nomeParticipante: dados.participanteNome,
    instituicao: dados.instituicao,
    nomeEvento: dados.eventoNome,
    periodo: formatarPeriodo(dados.dataInicio, dados.dataFim),
    cargaHoraria: `${dados.cargaHoraria} ${dados.cargaHoraria === 1 ? "hora" : "horas"}`,
    local: dados.local,
    responsavel: dados.responsavelNome,
    presenca: formatarDataHora(dados.presenteEm),
    codigo: dados.codigoCertificado,
  };
}

function prepararTexto(fonte: PDFFont, texto: string): string {
  return Array.from(texto.normalize("NFC"))
    .map((caractere) => {
      if (/\s/.test(caractere)) {
        return " ";
      }

      try {
        fonte.encodeText(caractere);
        return caractere;
      } catch {
        return "?";
      }
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function quebrarLinhas(
  texto: string,
  fonte: PDFFont,
  tamanho: number,
  larguraMaxima: number,
): string[] {
  const palavras = prepararTexto(fonte, texto).split(" ").filter(Boolean);
  const linhas: string[] = [];
  let linhaAtual = "";

  for (const palavra of palavras) {
    const candidata = linhaAtual ? `${linhaAtual} ${palavra}` : palavra;

    if (fonte.widthOfTextAtSize(candidata, tamanho) <= larguraMaxima) {
      linhaAtual = candidata;
      continue;
    }

    if (linhaAtual) {
      linhas.push(linhaAtual);
    }

    if (fonte.widthOfTextAtSize(palavra, tamanho) <= larguraMaxima) {
      linhaAtual = palavra;
      continue;
    }

    let parte = "";

    for (const caractere of Array.from(palavra)) {
      const tentativa = `${parte}${caractere}`;

      if (
        parte &&
        fonte.widthOfTextAtSize(tentativa, tamanho) > larguraMaxima
      ) {
        linhas.push(parte);
        parte = caractere;
      } else {
        parte = tentativa;
      }
    }

    linhaAtual = parte;
  }

  if (linhaAtual) {
    linhas.push(linhaAtual);
  }

  return linhas;
}

function desenharLinhaCentralizada(
  pagina: PDFPage,
  texto: string,
  y: number,
  tamanho: number,
  fonte: PDFFont,
  cor = COR_TEXTO,
): void {
  const largura = fonte.widthOfTextAtSize(texto, tamanho);

  pagina.drawText(texto, {
    x: (LARGURA_PAGINA - largura) / 2,
    y,
    size: tamanho,
    font: fonte,
    color: cor,
  });
}

function desenharBlocoCentralizado(
  pagina: PDFPage,
  texto: string,
  y: number,
  tamanho: number,
  fonte: PDFFont,
  alturaLinha: number,
  cor = COR_TEXTO,
): number {
  const linhas = quebrarLinhas(texto, fonte, tamanho, LARGURA_UTIL);

  for (const linha of linhas) {
    desenharLinhaCentralizada(pagina, linha, y, tamanho, fonte, cor);
    y -= alturaLinha;
  }

  return y;
}

export async function gerarCertificadoPdf(
  dados: DadosCertificado,
): Promise<Uint8Array> {
  const conteudo = montarConteudoCertificado(dados);
  const pdf = await PDFDocument.create();

  pdf.setTitle("Certificado de participação");
  pdf.setAuthor("Semana Acadêmica");
  pdf.setSubject("Certificado de participação em evento acadêmico");

  const pagina = pdf.addPage([LARGURA_PAGINA, ALTURA_PAGINA]);
  const fonteRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fonteNegrito = await pdf.embedFont(StandardFonts.HelveticaBold);

  pagina.drawRectangle({
    x: 28,
    y: 28,
    width: LARGURA_PAGINA - 56,
    height: ALTURA_PAGINA - 56,
    borderColor: COR_DESTAQUE,
    borderWidth: 1.5,
  });

  let y = 500;
  y = desenharBlocoCentralizado(
    pagina,
    "CERTIFICADO",
    y,
    38,
    fonteNegrito,
    44,
    COR_DESTAQUE,
  );
  y -= 10;
  y = desenharBlocoCentralizado(
    pagina,
    "Certificado de participação",
    y,
    13,
    fonteRegular,
    20,
    COR_SECUNDARIA,
  );
  y -= 26;
  y = desenharBlocoCentralizado(
    pagina,
    "Certificamos que",
    y,
    15,
    fonteRegular,
    22,
  );
  y -= 6;
  y = desenharBlocoCentralizado(
    pagina,
    conteudo.nomeParticipante,
    y,
    28,
    fonteNegrito,
    34,
  );
  y -= 4;

  if (conteudo.instituicao) {
    y = desenharBlocoCentralizado(
      pagina,
      `Instituição: ${conteudo.instituicao}`,
      y,
      13,
      fonteRegular,
      19,
      COR_SECUNDARIA,
    );
    y -= 4;
  }

  y = desenharBlocoCentralizado(
    pagina,
    "teve presença registrada no evento",
    y,
    14,
    fonteRegular,
    20,
  );
  y -= 4;
  y = desenharBlocoCentralizado(
    pagina,
    conteudo.nomeEvento,
    y,
    21,
    fonteNegrito,
    27,
    COR_DESTAQUE,
  );
  y -= 6;
  y = desenharBlocoCentralizado(
    pagina,
    `Realizado em ${conteudo.periodo}, com carga horária de ${conteudo.cargaHoraria}.`,
    y,
    13,
    fonteRegular,
    20,
  );

  if (conteudo.local) {
    y = desenharBlocoCentralizado(
      pagina,
      `Local: ${conteudo.local}`,
      y,
      13,
      fonteRegular,
      20,
    );
  }

  if (conteudo.responsavel) {
    y = desenharBlocoCentralizado(
      pagina,
      `Responsável: ${conteudo.responsavel}`,
      y,
      13,
      fonteRegular,
      20,
    );
  }

  y -= 10;
  pagina.drawLine({
    start: { x: MARGEM, y },
    end: { x: LARGURA_PAGINA - MARGEM, y },
    thickness: 1,
    color: COR_LINHA,
  });
  y -= 26;
  y = desenharBlocoCentralizado(
    pagina,
    `Presença registrada em ${conteudo.presenca}.`,
    y,
    12,
    fonteRegular,
    18,
    COR_SECUNDARIA,
  );
  y -= 4;
  desenharBlocoCentralizado(
    pagina,
    `Código do certificado: ${conteudo.codigo}`,
    y,
    13,
    fonteNegrito,
    18,
    COR_DESTAQUE,
  );

  return pdf.save();
}
