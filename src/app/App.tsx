import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { queryClient } from "../data";
import { cuidarAvisos } from "../data/avisosAca";
import { installKeyboardModality, ToastProvider } from "./ds";
import { router } from "./router";
import { seguirTeclado } from "./teclado";
import { ThemeProvider } from "./theme";
import { contarUso } from "./uso";

installKeyboardModality();
// el gesto de los botones de vidrio baja aparte: no hace falta para mostrar nada
import("./ds/vidrio").then((m) => m.installGlass());
seguirTeclado();
contarUso(router);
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
