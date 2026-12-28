import { handleSession } from "@bill-check/server";
import { server } from "../server";

export const POST = async (request: Request) =>
  handleSession(request, await server());
