import { handleEvents } from "@bill-check/server";
import { server } from "../server";

export const POST = async (request: Request) =>
  handleEvents(request, await server());
