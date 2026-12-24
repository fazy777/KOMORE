import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {...corsHeaders, 'Content-Type': 'application/json'},
});

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', {headers: corsHeaders});
  if (request.method !== 'POST') return json({error: 'Use POST.'}, 405);

  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const openAiKey = Deno.env.get('OPENAI_API_KEY');
  if (!authorization || !supabaseUrl || !anonKey || !openAiKey) {
    return json({error: 'The schedule service is not configured.'}, 500);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: {headers: {Authorization: authorization}},
    auth: {persistSession: false, autoRefreshToken: false},
  });

  try {
    const {data: userData, error: userError} = await supabase.auth.getUser();
    if (userError || !userData.user) return json({error: 'Sign in again to request an AI schedule.'}, 401);

    const body = await request.json();
    if (typeof body?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      return json({error: 'A valid schedule date is required.'}, 400);
    }
    if (!Array.isArray(body.tasks) || body.tasks.length > 40 || !Array.isArray(body.classes) || body.classes.length > 40) {
      return json({error: 'Too many schedule items. Send no more than 40 tasks and 40 class blocks.'}, 400);
    }

    const tasks = body.tasks.map((task: any) => ({
      id: String(task?.id || '').slice(0, 100),
      title: String(task?.title || '').slice(0, 160),
      deadline: String(task?.deadline || '').slice(0, 40),
      estimatedMinutes: Math.max(1, Math.min(600, Number(task?.estimatedMinutes) || 0)),
      priority: ['low', 'medium', 'high'].includes(task?.priority) ? task.priority : 'medium',
      category: String(task?.category || '').slice(0, 40),
    })).filter((task: any) => task.id && task.title);
    const classes = body.classes.map((item: any) => ({
      startTime: String(item?.startTime || '').slice(0, 5),
      endTime: String(item?.endTime || '').slice(0, 5),
    })).filter((item: any) => /^\d{2}:\d{2}$/.test(item.startTime) && /^\d{2}:\d{2}$/.test(item.endTime));
    const sleepTime = /^\d{2}:\d{2}$/.test(body?.profile?.sleepTime) ? body.profile.sleepTime : '23:00';
    const travelMinutes = Math.max(0, Math.min(240, Number(body?.profile?.travelMinutes) || 0));
    const nowTime = typeof body?.nowTime === 'string' && /^\d{2}:\d{2}$/.test(body.nowTime) ? body.nowTime : '08:00';

    const aiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {Authorization: `Bearer ${openAiKey}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({
        model: 'gpt-4.1-mini',
        store: false,
        input: [
          {
            role: 'system',
            content: 'You create a conservative one-day study timetable. Fixed class times are unavailable. Never schedule past the provided sleep time or before the provided earliest start. Respect task deadlines, estimated minutes and priority; do not invent task IDs. Leave reasonable short breaks between long work blocks. Return only task blocks, not classes. The app will validate every block and the student must approve the draft.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              date: body.date,
              earliestStart: nowTime,
              sleepTime,
              oneWayTravelMinutes: travelMinutes,
              fixedClassTimes: classes,
              tasks,
            }),
          },
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'daily_study_plan',
            strict: true,
            schema: {
              type: 'object',
              additionalProperties: false,
              properties: {
                rationale: {type: 'string'},
                blocks: {
                  type: 'array',
                  items: {
                    type: 'object',
                    additionalProperties: false,
                    properties: {
                      taskId: {type: 'string'},
                      startTime: {type: 'string'},
                      endTime: {type: 'string'},
                    },
                    required: ['taskId', 'startTime', 'endTime'],
                  },
                },
              },
              required: ['rationale', 'blocks'],
            },
          },
        },
      }),
    });

    const aiBody = await aiResponse.json();
    if (!aiResponse.ok) {
      console.error('OpenAI schedule suggestion failed:', aiBody?.error?.code || aiResponse.status);
      return json({error: 'AI schedule suggestions are temporarily unavailable.'}, 502);
    }
    if (typeof aiBody.output_text !== 'string') return json({error: 'AI returned no schedule suggestion.'}, 502);
    let suggestion: unknown;
    try {
      suggestion = JSON.parse(aiBody.output_text);
    } catch {
      return json({error: 'AI returned an unreadable schedule.'}, 502);
    }
    return json(suggestion);
  } catch (error) {
    console.error('Schedule suggestion failed:', error instanceof Error ? error.message : 'unknown error');
    return json({error: 'Could not create an AI schedule. Please try again.'}, 500);
  }
});
