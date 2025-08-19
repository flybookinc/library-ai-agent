import { error } from '../../../lib/logger';
import { generateMent } from '../../../services/mentService';
import { createMentStream, getErrorMessage } from '../../../lib/streamUtils';

export async function POST(request) {
  try {
    const { prompt } = await request.json();

    if (!prompt) {
      return Response.json({ message: 'Prompt is required' }, { status: 400 });
    }

    const stream = createMentStream(prompt, generateMent, getErrorMessage);

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    error('Gemini API Error:', error);
    return Response.json(
      {
        message: 'AI 추천맨트를 가져오는 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
