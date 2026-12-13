import Link from "next/link";

export function Pestanas({ telefono = false }: { telefono?: boolean }) {
  return <nav aria-label="Bandeja" className="mb-5 flex rounded-xl bg-muted p-1">
    {["A la tablet", "Al teléfono"].map((label, i) => {
      const actual = telefono === (i === 1);
      return <Link key={label} aria-current={actual ? "page" : undefined}
        href={i ? "/sistema/enviar" : "/sistema/bandeja"}
        className={`flex min-h-11 flex-1 items-center justify-center rounded-lg text-sm font-medium ${actual ? "bg-background shadow-sm" : "text-muted-foreground"}`}>
        {label}
      </Link>;
    })}
  </nav>;
}
