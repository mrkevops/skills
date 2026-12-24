def remove_events(conn, locker_id=None, before=None):
    sql = "DELETE FROM events"
    conditions, values = [], []
    if locker_id:
        conditions.append("locker_id = %s")
        values.append(locker_id)
    if before:
        conditions.append("created_at < %s")
        values.append(before)
    if conditions:
        sql += " WHERE " + " AND ".join(conditions)
    with conn.cursor() as cur:
        cur.execute(sql, values)
        return cur.rowcount
