-- CR-169 part 2 (Stavros 2026-12-18: "lets stick with my current breakout account for now ... from here on out lets use this math").
-- the current eval moves to this math. Undo: mode 'standard' here, risk_cap_usd and near_target_cap_usd back to 60 below.
update public.prop_pass_rules set mode = 'two_shot', shot1_risk_pct = 2.7, shot2_risk_pct = 2.0, slip_pct = 0.10, updated_at = now() where account_id = 'BRK-PRO-10K-2';
update public.prop_plan_rules set risk_cap_usd = 270, near_target_cap_usd = 270, updated_at = now() where account_id = 'BRK-PRO-10K-2';
