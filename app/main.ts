import Bun from "bun";
import type { ChatCompletionMessageParam } from "openai/resources";
import OpenAI from "openai";

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";
  const model = process.env.MODEL ?? "anthropic/claude-haiku-4.5";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  const messages = [
    { role: "user", content: prompt } as ChatCompletionMessageParam,
  ];

  while (true) {
    const response = await client.chat.completions.create({
      model: model,
      messages,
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

    messages.push({
      role: "assistant",
      content: response.choices[0].message.content,
      tool_calls: response.choices[0].message.tool_calls,
    });

    const toolCalls = response.choices[0].message.tool_calls;

    if (toolCalls && toolCalls.length > 0) {
      if (
        toolCalls[0].type === "function" &&
        toolCalls[0].function.name === "Read"
      ) {
        const functionArguments = JSON.parse(toolCalls[0].function.arguments);
        const filePath = functionArguments.file_path;
        const fileContents = await Bun.file(filePath).text();

        messages.push({
          role: "tool",
          tool_call_id: toolCalls[0].id,
          content: fileContents,
        });
      } else {
        console.error("No tool call found for this command", toolCalls);
      }
    } else {
      const message = response.choices[0].message;
      if (message.content) {
        process.stdout.write(message.content);
        process.exit(0);
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
