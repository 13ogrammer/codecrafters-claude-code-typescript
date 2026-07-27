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
              required: ["file_path"],
              properties: {
                file_path: {
                  type: "string",
                  description: "The path to the file to read",
                },
              },
            },
          },
        },
        {
          type: "function",
          function: {
            name: "Write",
            description: "Write a file to the local filesystem",
            parameters: {
              type: "object",
              required: ["file_path", "content"],
              properties: {
                file_path: {
                  type: "string",
                  description: "The path to the file to write",
                },
                content: {
                  type: "string",
                  description: "The content to write to the file",
                },
              },
            },
          },
        },
        {
          type: "function",
          function: {
            name: "Bash",
            description: "Run a bash command on the local system",
            parameters: {
              type: "object",
              required: ["command"],
              properties: {
                command: {
                  type: "string",
                  description: "The bash command to run",
                },
              },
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

    const toolCalls = response.choices[0].message.tool_calls ?? [];

    if (toolCalls.length === 0) {
      const message = response.choices[0].message;
      if (message.content) {
        process.stdout.write(message.content);
        process.exit(0);
      }
    }

    for (const toolCall of toolCalls) {
      if (toolCall.type !== "function") {
        console.error("Unsupported tool call type", toolCall.type);
        continue;
      }

      if (toolCall.function.name === "Read") {
        const functionArguments = JSON.parse(toolCall.function.arguments);
        const filePath = functionArguments.file_path;
        const fileContents = await Bun.file(filePath).text();

        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: fileContents,
        });
      }

      if (toolCall.function.name === "Write") {
        const functionArguments = JSON.parse(toolCall.function.arguments);
        const filePath = functionArguments.file_path;
        const content = functionArguments.content;

        const file = Bun.file(filePath);
        await Bun.write(file, content);

        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: `Wrote to ${filePath}`,
        });
      }

      if (toolCall.function.name === "Bash") {
        const functionArguments = JSON.parse(toolCall.function.arguments);
        const command = functionArguments.command;

        const { stdout, stderr } = Bun.spawnSync(["bash", "-c", command], {
          stdout: "pipe",
          stderr: "pipe",
        });

        if (stderr.length > 0) {
          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: `Error running command "${command}": ${stderr.toString()}`,
          });
        } else {
          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: stdout.toString(),
          });
        }
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
