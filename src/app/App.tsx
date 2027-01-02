import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { queryClient } from "../data";
import { cuidarAvisos } from "../data/avisosAca";
import { actualizarSola } from "./actualizar";
import { installKeyboardModality, ToastProvider } from "./ds";
import { router } from "./router";
import { seguirTeclado } from "./teclado";
import { ThemeProvider } from "./theme";
import { contarUso } from "./uso";

installKeyboardModality();
seguirTeclado();
contarUso(router);
actualizarSola(router);
cuidarAvisos();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
