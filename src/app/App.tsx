import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { queryClient } from "../data";
import { installKeyboardModality, ToastProvider } from "./ds";
import { router } from "./router";
import { seguirTeclado } from "./teclado";
import { ThemeProvider } from "./theme";
import { contarUso } from "./uso";

installKeyboardModality();
seguirTeclado();
contarUso(router);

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
