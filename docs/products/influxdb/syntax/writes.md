# 写入、覆盖与删除

InfluxDB 基于 TSM 追加写存储引擎，使用简洁的纯文本 **Line Protocol** 进行高吞吐时序点位写入。本页整理写入、覆写修正、天然幂等主键陷阱与数据清理规范；跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，容器实测样例见 [示例数据操作](../sample-data-ops)。

## 1. Line Protocol 批量写入 {#insert}

- **语法格式**：`<measurement>,<tag_key>=<tag_val> <field_key>=<field_val> <timestamp>`（Measurement 与 Tag 间用逗号，Tag 集与 Field 集之间用空格，Field 集与时间戳之间用空格；整型值末尾加 `i` 区分浮点）。
- **批量提交**：通过 `POST /api/v2/write?org=<org>&bucket=<bucket>&precision=ns` 批量写入，建议每批聚合 **5,000 行左右**并开启 gzip 压缩，以最大化 TSM 压缩比与写入吞吐。

```text
api_metrics,region=cn-east,host=web-prod-01 latency_ms=42.5,status_code=200i 1759276800000000000
api_metrics,region=cn-east,host=web-prod-01 latency_ms=51.2,status_code=200i 1759276860000000000
```

---

## 2. 历史点位覆写修正 {#update}

TSM 块不可原地修改，InfluxDB 不提供 SQL `UPDATE` 语句。若需修正某历史时间点的指标值，直接重新写入**完全相同的 Measurement、全部 Tag 键值对、Field 名与 Timestamp** 即可在读取归并及后台 TSM Compaction 时覆盖旧值。

::: warning 修改 Tag 不会覆盖原记录
Tag 是 Series Key 的一部分：若重放数据时哪怕改动了一个 Tag 值，引擎会将其视为**全新的时间序列**并存，而不会覆盖原有 Series 的历史点位！
:::

---

## 3. 天然幂等唯一键与静默覆盖陷阱 {#upsert}

- **天然幂等唯一键（Series Key + Timestamp）**：
  - 在 InfluxDB 中，**`(Bucket, Measurement, 排序后的全体 Tag 键值对, Field 名, 精确到纳秒的 Timestamp)`** 构成天然唯一主键！重复写入相同主键的点位，新 Field 值会在 TSM Compaction 时自动幂等覆盖旧值（无需额外 `UPSERT` 语法）。
- **经典静默覆盖踩坑**：
  - 若业务本意是追加两条不同的订单或告警事件，却用了**相同秒级时间戳与相同 Tag 集**，后一条会静默覆盖前一条！
  - 事件流若存在同毫秒/同秒并发，必须附加区分槽位的低基数 Tag 或递增纳秒偏移量。

---

## 4. 按区间删除与 Retention Policy 自动淘汰 {#delete}

- **手动按区间删除**：`POST /api/v2/delete?org=<org>&bucket=<bucket>` 传入 `start`、`stop` 与可选 `predicate`（注意 `predicate` **仅支持按 `_measurement` 与 Tag 过滤，不支持按 Field 值删除**）。
- **生产过期红线**：TSM 手动删除会写入墓碑并触发高 I/O 压缩；常规监控与遥测数据的周期淘汰应配置 Bucket 的 **Retention Policy（数据保留策略）**，由后台按整个 Shard 文件直接物理删除，零写放大。

```json
POST /api/v2/delete?org=lab-org&bucket=telemetry_lab
{
  "start": "2026-09-01T00:00:00Z",
  "stop": "2026-09-02T00:00:00Z",
  "predicate": "_measurement=\"api_metrics\" AND host=\"web-staging-01\""
}
```
