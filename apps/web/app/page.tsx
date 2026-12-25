import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center p-4">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>
            <h1>Bill Check</h1>
          </CardTitle>
          <CardDescription>
            The project is set up. No features are built yet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button disabled>Check a bill</Button>
        </CardContent>
      </Card>
    </main>
  );
}
