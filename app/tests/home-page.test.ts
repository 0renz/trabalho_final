import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Home from "../src/app/page";

vi.mock("next/link", async () => {
  const { createElement } = await import("react");

  return {
    default: ({
      href,
      children,
    }: {
      href: string;
      children: ReactNode;
    }) => createElement("a", { href }, children),
  };
});

describe("página inicial", () => {
  it("oferece acesso aos eventos e à consulta de certificados", () => {
    const html = renderToStaticMarkup(createElement(Home));

    expect(html).toContain('href="/eventos"');
    expect(html).toContain("Ver eventos publicados");
    expect(html).toContain('href="/certificados"');
    expect(html).toContain("Consultar certificado");
    expect(html).not.toContain('href="/admin');
    expect(html).not.toContain('href="/login');
  });
});
