import OpenAI from "openai";

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OLLAMA_API_KEY ?? "ollama";
  const baseURL = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/v1";

  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  const response = await client.chat.completions.create({
    model: "llama3.2:3b",
    messages: [{ role: "user", content: prompt }],
    tools: [
      {
        type: "function",
        function: {
          name: "Read",
          description: "Read a file from the local filesystem",
          parameters: {
            type: "object",
            properties: {
              file_path: {
                type: "string",
                description: "The path to the file to read",
              },
            },
            required: ["file_path"],
          },
        },
      },
    ],
  });

  if (!response.choices || response.choices.length === 0) {
    throw new Error("no choices in response");
  }

  // You can use print statements as follows for debugging, they'll be visible when running tests.
  // console.error("Logs from your program will appear here!");

  // TODO: Uncomment the lines below to pass the first stage
  // console.log(JSON.stringify(response, null, 2));
  console.log(response.choices[0].message.tool_calls?.length ?? 0);

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
