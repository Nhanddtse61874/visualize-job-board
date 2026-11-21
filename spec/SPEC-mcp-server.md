# Spec: Dev Cockpit · `mcp-server` — V1

MCP server của dashboard, để một session Claude Code tra cứu task, plan và evidence.

## Phạm vi chức năng

- **Địa chỉ:** `http://127.0.0.1:<cổng>/mcp` (Streamable HTTP). Kết nối một lần bằng `claude mcp add --transport http dev-cockpit http://127.0.0.1:4000/mcp`.
- **Ba công cụ, đều chỉ đọc:**
  - `list_tasks`: việc cá nhân trong dashboard và ticket Jira được giao; lọc theo nguồn.
  - `get_plan`: plan của một việc cá nhân dưới dạng markdown.
  - `search_logs`: tìm trong thư mục logs, không phân biệt hoa thường và dấu; lọc theo mục log.
- **Bật/tắt:** theo công tắc "MCP server của dashboard" ở Module & cài đặt; khi tắt, mọi yêu cầu nhận mã 503.

## Quyết định

- Không giữ trạng thái giữa các lần gọi: mỗi yêu cầu dùng một server mới.
- Không có công cụ ghi. Session chỉ đọc được dữ liệu, không sửa được dashboard.
- Cũng như mọi địa chỉ khác của server, `/mcp` chỉ nhận yêu cầu từ chính máy này.
- `get_plan` lấy plan hiện tại từ module việc cá nhân; khi chưa có thì lấy bản đã duyệt mới nhất trong `logs/plan/`.

## Success Criteria

1. Một MCP client thật kết nối được và thấy đúng ba công cụ.
2. `search_logs` với "chot dung redis" trả về dòng "Chốt dùng Redis…".
3. Tham số sai bị từ chối.
4. Tắt công tắc: 503.

## Nối với `tasks-plan`

- `list_tasks` trả việc cá nhân (tên, group, trạng thái, hạn, có plan hay không).
- `get_plan` trả plan hiện tại theo tên task (khớp chính xác, sau đó khớp không dấu); không có thì lấy bản mới nhất trong thư mục logs.
