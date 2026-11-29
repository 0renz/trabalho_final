import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ConfiguracaoAutenticacaoError,
  NaoAutenticadoError,
  exigirSessaoAdmin,
} from "@/lib/session";

export async function exigirSessaoAdminOuRedirecionar(): Promise<void> {
  try {
    await exigirSessaoAdmin(await cookies());
  } catch (erro) {
    if (
      erro instanceof NaoAutenticadoError ||
      erro instanceof ConfiguracaoAutenticacaoError
    ) {
      redirect("/login");
    }

    throw erro;
  }
}
