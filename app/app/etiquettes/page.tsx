import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import Labels from "./Labels";
import "./labels.css";

export const metadata = { title: "Étiquettes — Confirmo" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await getSession())) redirect("/login");
  return <Labels />;
}
