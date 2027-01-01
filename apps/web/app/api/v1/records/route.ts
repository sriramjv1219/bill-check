import { handleSave } from "@bill-check/server";
import { server } from "../server";

export const POST = async (request: Request) =>
  handleSave(request, await server());
