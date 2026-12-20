import record from '../../../../demos/mongodb/official-search.json';
import type { SampleSupplement } from './sampleData';

const { search, vector } = record.result;
const textId = '15-search-movies';
const vectorId = '16-vector-search';
const digest = (id: string) => record.cases.find(row => row.id === id)!.inputSha256;

export const mongoSearch: SampleSupplement = {
  datasetId: 'mongo-samples', sourceRunId: record.sourceRunId,
  engine: 'Atlas Local 8.0.40 · WSL · Podman ' + record.engine.version, capturedAt: record.capturedAt,
  examples: [
    {
      id: textId, inputSha256: digest(textId),
      result: [{ total: search.original.total, movies: search.original.movies }],
      notes: [
        '原始条件命中 ' + search.original.total + ' 部。表格展示分面统计和影片摘要。',
        '对照条件 train 与 Edwin S. Porter 命中 ' + search.control.movies[0].title + '。',
      ],
    },
    {
      id: vectorId, inputSha256: digest(vectorId),
      result: vector.original.map(({ id, title, year, score }) => ({ title, year, score, _id: { $oid: id } })),
      notes: [
        '查询向量直接来自 ' + vector.seed.title + '（' + vector.seed.year + '）的 ' + vector.dimensions + ' 维剧情向量。',
        '保留原管道的 ID、分数和顺序，另按 ID 补充片名与年份。原片和同名文档均可出现在前五条中。',
      ],
    },
  ],
};

export const movieRecommendations = vector.recommendations;
