import { TrayCalendar } from "../ui/TrayCalendar";

/* Takvim — saat baloncuğundaki takvimin bağımsız uygulama hali:
   ay/hafta/yıl görünümü ve klavye gezinmesi aynı çekirdeği paylaşır. */
export function Calendar() {
  return (
    <div className="h-full overflow-y-auto bg-gradient-to-br from-slate-950 to-slate-900 p-4">
      <div className="mx-auto w-full max-w-sm text-white [&_[data-selected-date]]:py-2">
        <TrayCalendar embedded />
      </div>
    </div>
  );
}
