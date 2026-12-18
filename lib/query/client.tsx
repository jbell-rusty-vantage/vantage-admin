"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { clearFieldProof } from "@/components/records/field-proof";
import { useEffect, useState } from "react";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  useEffect(() => {
    const clear = () => clearFieldProof(queryClient);
    window.addEventListener("record-saved", clear);
    const stop = queryClient.getQueryCache().subscribe(event => {
      if (event.type !== "updated" || event.action.type !== "invalidate") return;
      const root = event.query.queryKey[0];
      if(root === "lists" || root === "details") clear();
    });
    return () => { stop(); window.removeEventListener("record-saved", clear); };
  }, [queryClient]);
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
