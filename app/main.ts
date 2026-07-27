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

  const response = await client.chat.completions.create({
    model: model,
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
  // console.log(JSON.stringify(response, null, 2));

  // TODO: Uncomment the lines below to pass the first stage
  if (
    response.choices[0].message.tool_calls &&
    response.choices[0].message.tool_calls.length >= 1
  ) {
    const tool = response.choices[0].message.tool_calls[0];
    if (tool.type !== "function") {
      throw new Error("no function in tool call");
    }
    const functionName = tool.function.name;
    const args = JSON.parse(tool.function.arguments);

    // console.log(`Function name: ${functionName}`);
    // console.log(`Arguments: ${JSON.stringify(args)}`);

    const result = eval(`${functionName}(args)`);

    const followUpResponse = await client.chat.completions.create({
      model: model,
      messages: [
        { role: "user", content: prompt },
        {
          role: "assistant",
          content: `The result of the function call is: ${result}`,
        },
      ],
    });

    if (
      !followUpResponse.choices ||
      followUpResponse.choices.length === 0 ||
      !followUpResponse.choices[0].message.content
    ) {
      throw new Error("no choices in follow-up response");
    }

    console.log(followUpResponse.choices[0].message.content);
  } else {
    console.log(response.choices[0].message.content);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
