/// Accept additive top-level columns, but require the v1 book projection.
pub fn validate(schema: &[(String, String)]) -> Result<(), String> {
    let kind = |name: &str| -> Result<String, String> {
        let mut matches = schema.iter().filter(|f| f.0 == name);
        let k = matches.next().ok_or_else(|| format!("missing {name}"))?;
        if matches.next().is_some() {
            return Err(format!("duplicate {name}"));
        }
        Ok(k.1.to_ascii_uppercase())
    };
    for name in ["dex", "coin"] {
        if kind(name)? != "VARCHAR" {
            return Err(format!("invalid {name}"));
        }
    }
    if !matches!(
        kind("time")?.as_str(),
        "TIMESTAMP" | "TIMESTAMP WITH TIME ZONE" | "TIMESTAMP_NS" | "TIMESTAMP_MS"
    ) {
        return Err("invalid time".into());
    }
    for name in ["block_time_ms", "block_number"] {
        if !matches!(
            kind(name)?.as_str(),
            "BIGINT" | "UBIGINT" | "INTEGER" | "UINTEGER"
        ) {
            return Err(format!("invalid {name}"));
        }
    }
    for name in ["bids", "asks"] {
        let ty = kind(name)?;
        let body = ty
            .strip_prefix("STRUCT(")
            .and_then(|s| s.strip_suffix(")[]"))
            .ok_or("invalid levels")?;
        let fields: Vec<_> = body
            .split(',')
            .map(|s| s.split_whitespace().collect::<Vec<_>>())
            .collect();
        for field in ["PX", "SZ", "N"] {
            let mut entry = fields
                .iter()
                .filter(|v| v.len() == 2 && v[0].trim_matches('"') == field);
            let ty = entry
                .next()
                .ok_or_else(|| format!("missing {name}.{field}"))?[1];
            if entry.next().is_some()
                || !(if field == "N" {
                    matches!(
                        ty,
                        "INTEGER" | "UINTEGER" | "BIGINT" | "UBIGINT" | "SMALLINT" | "USMALLINT"
                    )
                } else {
                    ty == "VARCHAR"
                })
            {
                return Err(format!("invalid {name}.{field}"));
            }
        }
    }
    Ok(())
}
