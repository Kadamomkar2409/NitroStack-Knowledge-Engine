"""Count untruncated rerank inputs using Voyage's published model tokenizer."""

import json
import sys

from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer


revisions = {
    "rerank-3-lite": "a44217a6a784556353ae851355d7852d2bc80f40",
    "rerank-3": "2d2c29517b5c3bbf130c879fda12b1678e598158",
}
payload = json.load(sys.stdin.buffer)
model = payload["model"]
path = hf_hub_download(
    repo_id=f"voyageai/{model}", filename="tokenizer.json", revision=revisions[model], token=False
)
tokenizer = Tokenizer.from_file(path)
tokenizer.no_truncation()
tokenizer.no_padding()
query_tokens = len(tokenizer.encode(payload["query"]).ids)
documents = tokenizer.encode_batch(payload["documents"])
# Count the repeated query and leave room for per-pair formatting tokens.
print(sum(query_tokens + len(document.ids) + 16 for document in documents))
