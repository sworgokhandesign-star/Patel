import {
  handleAnalyzeInsights,
  type ApiRequestLike,
  type ApiResponseLike,
} from '../_lib/analyzeInsights';

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  await handleAnalyzeInsights(req, res);
}
