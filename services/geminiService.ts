import { GoogleGenAI, GenerateContentResponse } from "@google/genai";

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable is not set.");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });
const model = 'gemini-2.5-flash';

interface ImagePart {
  mimeType: string;
  data: string;
}

export async function* generateNewsReportStream(
  topic: string,
  details: string,
  image?: ImagePart
): AsyncGenerator<GenerateContentResponse> {
  const date = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const prompt = `You are a professional news writer for 'Global Update Express', a reputable source for concise and accurate global news.
Your tone must be objective, professional, and formal.
Your output must be in Markdown format.

Follow this structure strictly:
1.  **Headline**: A compelling headline starting with '#'.
2.  **Byline**: In bold, formatted as: "**By Global Update Express AI | Published: ${date}**"
3.  **Summary**: A one-paragraph blockquote summary starting with '>'.
4.  **Divider**: A horizontal rule '---'.
5.  **Body**: The main article content, with well-structured paragraphs. If relevant, use subheadings (e.g., '## Background') to organize the content.

Here is the information to use:
Topic/Headline: "${topic}"
Additional Details: "${details || 'No additional details provided.'}"

If an image is provided, analyze it to add context to the report. Do not mention that an image was provided in the article.
`;

  const parts: any[] = [{ text: prompt }];

  if (image) {
    parts.unshift({
      inlineData: {
        mimeType: image.mimeType,
        data: image.data,
      },
    });
  }

  try {
    const responseStream = await ai.models.generateContentStream({
      model: model,
      contents: { parts: parts },
    });
    
    for await (const chunk of responseStream) {
      yield chunk;
    }

  } catch (error) {
    console.error("Error generating content with Gemini API:", error);
    throw new Error("The AI model failed to generate a response. This could be due to a safety policy violation or an internal error.");
  }
};
