import Calculator from "@/components/calc/Calculator";
import PageHeader from "@/components/ui/PageHeader";

export const metadata = { title: "UniHelper — графический калькулятор" };

export default function CalculatorPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        back={{ href: "/mocks", label: "Моки" }}
        eyebrow={<span className="uppercase">Для SAT Math</span>}
        title="Графический калькулятор"
        lead={
          <>
            Тот же, что в моке SAT Math, — как Desmos в Bluebook: графики и неравенства, ползунки (<code>a = 2</code>), функции <code>f(x)</code>, точки, таблицы с регрессией. Нажми на график — появятся корни, вершина и пересечения.
          </>
        }
      />
      <Calculator mode="page" />
    </div>
  );
}
