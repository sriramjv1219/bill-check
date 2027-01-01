import { handleDelete } from "@bill-check/server";
import { server } from "../../server";

export const POST = async (request: Request) =>
  handleDelete(request, await server());
