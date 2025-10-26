import axios from "axios";

const HUGGINGFACE_URLS = {
  sentiment: "https://router.huggingface.co/hf-inference/models/distilbert/distilbert-base-uncased-finetuned-sst-2-english",
  ai_detector: "https://api-inference.huggingface.co/models/Hello-SimpleAI/chatgpt-detector-roberta",
};

const headers = (apiKey) => ({
  Authorization: `Bearer ${apiKey}`,
});

async function callModelWithRetry(url, data, apiKey, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const start = performance.now();
      const response = await axios.post(url, data, { headers: headers(apiKey) });
      const runtime = performance.now() - start;
      // console.log("From analyze review",response.data);
      
      return { result: response.data, runtime };
    } catch (err) {
      if (i === retries) throw err;
      await new Promise((res) => setTimeout(res, 1000));
    }
  }
}

export async function analyzeReview(username, review, apiKey) {
  console.log(`Analyzing review for ${username}...`);

  const [sentimentRes, aiRes] = await Promise.allSettled([
    callModelWithRetry(HUGGINGFACE_URLS.sentiment, { inputs: review }, apiKey),
    callModelWithRetry(HUGGINGFACE_URLS.ai_detector, { inputs: `${username} ${review}` }, apiKey),
  ]);
  
  console.log("Sentiment Result:", sentimentRes, "AI Detection Result:", aiRes);

  // Extract sentiment
  const sentiment_score =
    sentimentRes.status === "fulfilled"
      ? Number(sentimentRes.value?.result?.[0]?.[0]?.score || 0.5)
      : 0.5;
    const sentiment_label =
    sentimentRes.status === "fulfilled"
      ? sentimentRes.value?.result?.[0]?.[0]?.label || "NEUTRAL"
      : "NEUTRAL";

  // Extract AI detection result safely
  let ai_probability = 0.5;
  let ai_label = "Unknown";

  if (aiRes.status === "fulfilled") {
    const rawResult = aiRes.value?.result?.[0];
    console.log("Raw AI Detection Result:", rawResult);
    
    if(rawResult?.[0].score > rawResult?.[1].score){
      ai_probability = rawResult?.[0].score;
      ai_label = rawResult?.[0].label;
      console.log("AI Detection - Higher score label:", ai_label, "with probability:", ai_probability);
    }
    else if(rawResult?.[0].score === rawResult?.[1].score){
      ai_probability = rawResult?.[0].score;
      ai_label = "Suspicious";
      console.log("AI Detection - Equal score for both labels with probability:", ai_probability);
    }
    else{
      ai_probability = rawResult?.[1].score;
      ai_label = "AI-like";
      console.log("AI Detection - Higher score label:", ai_label, "with probability:", ai_probability);
    }
  }

  // Compute authenticity score safely
  const authenticity_score = Number(
    ((sentiment_score * 0.6) + ((1 - ai_probability) * 0.4)).toFixed(2)
  );

  return {
    username,
    review,
    sentiment: sentiment_label,
    sentiment_score,
    ai_detection: { ai_probability, label: ai_label },
    authenticity_score,
    model_runtime_ms:
      (sentimentRes.value?.runtime || 0) + (aiRes.value?.runtime || 0),
  };
}

