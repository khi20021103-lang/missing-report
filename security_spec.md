# Security Specification: Lost & Found Board

## 1. Data Invariants
- Every document in `/lost_items/{itemId}` must have a valid ID (`^[a-zA-Z0-9_-]{1,128}$`).
- No PII fields (`name`, `phone`, `contact`, `studentId`, `email`) are permitted anywhere in the document schema; only `itemName`, `category`, `foundLocation`, `status`, `createdAt`, and optional `returnedAt` are allowed.
- Newly created items must start with `status == "보관중"` and `createdAt == request.time`.
- Existing items can only transition once from `status == "보관중"` to `status == "반환 완료"` (terminal state lock), with `itemName`, `category`, `foundLocation`, and `createdAt` strictly immutable, and `returnedAt == request.time`.
- List queries must be bounded (`limit <= 100`).
- Document deletion is disabled (`allow delete: if false`).

## 2. Adversarial ("Dirty Dozen") Payloads Rejected by Rules
1. **Shadow/PII Field on Create**: `{ itemName: "우산", category: "생활용품", foundLocation: "도서관", status: "보관중", createdAt: serverTimestamp, phone: "010-1234-5678" }` -> Rejected by `keys().hasOnly(...)`.
2. **Initial Status Skip**: `{ ..., status: "반환 완료" }` on create -> Rejected by `incoming().status == "보관중"`.
3. **Spoofed Past Timestamp**: `{ ..., createdAt: "2020-01-01T00:00:00Z" }` -> Rejected by `incoming().createdAt == request.time`.
4. **Oversized `itemName` (> 80 chars)** -> Rejected by `size() <= 80`.
5. **Empty `foundLocation` (0 chars)** -> Rejected by `size() >= 1`.
6. **Invalid `category` Type (number instead of string)** -> Rejected by `is string`.
7. **ID Poisoning (`/lost_items/bad$id` or >128 chars)** -> Rejected by `isValidId(itemId)`.
8. **Revert Terminal State (`반환 완료` -> `보관중`)** -> Rejected by `existing().status == "보관중"`.
9. **Mutate Immutable `itemName` During Return** -> Rejected by `incoming().itemName == existing().itemName`.
10. **Ghost Field on Update (`affectedKeys` includes extra field)** -> Rejected by `affectedKeys().hasOnly(['status', 'returnedAt'])`.
11. **Unbounded List Query (missing `limit` or `limit > 100`)** -> Rejected by `request.query.limit != null && request.query.limit <= 100`.
12. **Delete Attempt on `/lost_items/{itemId}`** -> Rejected by `allow delete: if false`.
