import { RouterProvider } from "@tanstack/react-router";
import { installKeyboardModality, ToastProvider } from "./ds";
import { router } from "./router";
import { ThemeProvider } from "./theme";

installKeyboardModality();

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ThemeProvider>
  );
}
