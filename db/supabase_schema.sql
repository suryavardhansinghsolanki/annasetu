BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL, 
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 20261217_0001

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE app_metadata (
    id UUID NOT NULL, 
    key VARCHAR(120) NOT NULL, 
    value VARCHAR(512) NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (key)
);

INSERT INTO alembic_version (version_num) VALUES ('20261217_0001') RETURNING alembic_version.version_num;

-- Running upgrade 20261217_0001 -> 20261218_0002

CREATE TABLE users (
    id UUID NOT NULL, 
    email VARCHAR(255) NOT NULL, 
    phone VARCHAR(32), 
    full_name VARCHAR(160) NOT NULL, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (email)
);

CREATE TABLE organisations (
    id UUID NOT NULL, 
    name VARCHAR(200) NOT NULL, 
    role VARCHAR(40) NOT NULL, 
    verification_status VARCHAR(32) NOT NULL, 
    address VARCHAR(400) NOT NULL, 
    license_ref VARCHAR(120), 
    contact_name VARCHAR(120) NOT NULL, 
    contact_email VARCHAR(255) NOT NULL, 
    lat FLOAT NOT NULL, 
    lng FLOAT NOT NULL, 
    storage_capabilities JSON NOT NULL, 
    dietary_supported JSON NOT NULL, 
    is_open BOOLEAN DEFAULT true NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id)
);

CREATE TABLE memberships (
    id UUID NOT NULL, 
    user_id UUID NOT NULL, 
    organisation_id UUID NOT NULL, 
    role VARCHAR(40) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_user_org UNIQUE (user_id, organisation_id), 
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
    FOREIGN KEY(organisation_id) REFERENCES organisations (id) ON DELETE CASCADE
);

CREATE TABLE otp_challenges (
    id UUID NOT NULL, 
    identifier VARCHAR(255) NOT NULL, 
    otp_hash VARCHAR(128) NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    used_at TIMESTAMP WITH TIME ZONE, 
    attempts INTEGER DEFAULT '0' NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id)
);

CREATE TABLE donor_profiles (
    id UUID NOT NULL, 
    organisation_id UUID NOT NULL, 
    reliability_score FLOAT NOT NULL, 
    violations_count INTEGER DEFAULT '0' NOT NULL, 
    normal_max_portions INTEGER DEFAULT '500' NOT NULL, 
    is_suspended BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (organisation_id), 
    FOREIGN KEY(organisation_id) REFERENCES organisations (id) ON DELETE CASCADE
);

CREATE TABLE safety_rule_configs (
    id UUID NOT NULL, 
    version VARCHAR(80) NOT NULL, 
    rules_json JSON NOT NULL, 
    weights_json JSON NOT NULL, 
    is_active BOOLEAN DEFAULT true NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (version)
);

CREATE TABLE donations (
    id UUID NOT NULL, 
    code VARCHAR(32) NOT NULL, 
    donor_org_id UUID NOT NULL, 
    food_name VARCHAR(200) NOT NULL, 
    category VARCHAR(40) NOT NULL, 
    dietary VARCHAR(16) NOT NULL, 
    total_portions INTEGER NOT NULL, 
    remaining_portions INTEGER NOT NULL, 
    unit VARCHAR(32) NOT NULL, 
    prep_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    declared_use_by TIMESTAMP WITH TIME ZONE NOT NULL, 
    pickup_window_end TIMESTAMP WITH TIME ZONE NOT NULL, 
    storage_class VARCHAR(32) NOT NULL, 
    handling_history TEXT NOT NULL, 
    already_served BOOLEAN NOT NULL, 
    allergens_declared BOOLEAN NOT NULL, 
    allergens_list JSON NOT NULL, 
    temperature_celsius FLOAT, 
    photo_storage_key VARCHAR(300), 
    photo_hash VARCHAR(128), 
    donor_declaration BOOLEAN NOT NULL, 
    lat FLOAT NOT NULL, 
    lng FLOAT NOT NULL, 
    status VARCHAR(32) NOT NULL, 
    version INTEGER DEFAULT '1' NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT ck_donations_total_pos CHECK (total_portions > 0), 
    CONSTRAINT ck_donations_remaining_nonneg CHECK (remaining_portions >= 0), 
    UNIQUE (code), 
    FOREIGN KEY(donor_org_id) REFERENCES organisations (id)
);

CREATE TABLE screening_results (
    id UUID NOT NULL, 
    donation_id UUID NOT NULL, 
    rule_version VARCHAR(80) NOT NULL, 
    decision VARCHAR(48) NOT NULL, 
    reason_codes JSON NOT NULL, 
    reason_summary TEXT NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(donation_id) REFERENCES donations (id) ON DELETE CASCADE
);

CREATE TABLE safety_reviews (
    id UUID NOT NULL, 
    donation_id UUID NOT NULL, 
    reviewer_user_id UUID NOT NULL, 
    decision VARCHAR(32) NOT NULL, 
    note TEXT NOT NULL, 
    rule_version VARCHAR(80) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(donation_id) REFERENCES donations (id) ON DELETE CASCADE, 
    FOREIGN KEY(reviewer_user_id) REFERENCES users (id)
);

CREATE TABLE checkpoints (
    id UUID NOT NULL, 
    donation_id UUID NOT NULL, 
    actor_user_id UUID NOT NULL, 
    stage VARCHAR(24) NOT NULL, 
    measured_celsius FLOAT NOT NULL, 
    note VARCHAR(300) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(donation_id) REFERENCES donations (id) ON DELETE CASCADE, 
    FOREIGN KEY(actor_user_id) REFERENCES users (id)
);

CREATE TABLE demands (
    id UUID NOT NULL, 
    receiver_org_id UUID NOT NULL, 
    is_community_fridge BOOLEAN NOT NULL, 
    accepted_dietary JSON NOT NULL, 
    excluded_allergens JSON NOT NULL, 
    storage_capabilities JSON NOT NULL, 
    required_portions INTEGER NOT NULL, 
    remaining_portions INTEGER NOT NULL, 
    open_until TIMESTAMP WITH TIME ZONE NOT NULL, 
    urgency FLOAT NOT NULL, 
    reliability FLOAT NOT NULL, 
    fairness_boost FLOAT NOT NULL, 
    fridge_stock_note VARCHAR(300), 
    status VARCHAR(24) NOT NULL, 
    version INTEGER DEFAULT '1' NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT ck_demands_req_pos CHECK (required_portions > 0), 
    CONSTRAINT ck_demands_rem_nonneg CHECK (remaining_portions >= 0), 
    FOREIGN KEY(receiver_org_id) REFERENCES organisations (id)
);

CREATE TABLE transport_capacity (
    id UUID NOT NULL, 
    partner_org_id UUID NOT NULL, 
    driver_user_id UUID NOT NULL, 
    mode VARCHAR(32) NOT NULL, 
    vehicle_type VARCHAR(120) NOT NULL, 
    max_portions INTEGER NOT NULL, 
    supports_hot BOOLEAN NOT NULL, 
    supports_chilled BOOLEAN NOT NULL, 
    available BOOLEAN NOT NULL, 
    shift_active BOOLEAN NOT NULL, 
    training_completed BOOLEAN NOT NULL, 
    estimated_rate_paise INTEGER NOT NULL, 
    lat FLOAT NOT NULL, 
    lng FLOAT NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(partner_org_id) REFERENCES organisations (id), 
    FOREIGN KEY(driver_user_id) REFERENCES users (id)
);

CREATE TABLE allocations (
    id UUID NOT NULL, 
    donation_id UUID NOT NULL, 
    demand_id UUID NOT NULL, 
    receiver_org_id UUID NOT NULL, 
    allocated_portions INTEGER NOT NULL, 
    delivered_portions INTEGER DEFAULT '0' NOT NULL, 
    residual_portions INTEGER DEFAULT '0' NOT NULL, 
    residual_reason VARCHAR(240), 
    score FLOAT NOT NULL, 
    status VARCHAR(32) NOT NULL, 
    recall_acknowledged BOOLEAN DEFAULT false NOT NULL, 
    acknowledged_at TIMESTAMP WITH TIME ZONE, 
    version INTEGER DEFAULT '1' NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(donation_id) REFERENCES donations (id), 
    FOREIGN KEY(demand_id) REFERENCES demands (id), 
    FOREIGN KEY(receiver_org_id) REFERENCES organisations (id)
);

CREATE TABLE jobs (
    id UUID NOT NULL, 
    allocation_id UUID NOT NULL, 
    donation_id UUID NOT NULL, 
    transport_capacity_id UUID NOT NULL, 
    driver_user_id UUID NOT NULL, 
    distance_km FLOAT NOT NULL, 
    eta_minutes INTEGER NOT NULL, 
    estimated_cost_paise INTEGER NOT NULL, 
    status VARCHAR(32) NOT NULL, 
    offer_expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    cancellation_reason VARCHAR(240), 
    version INTEGER DEFAULT '1' NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(allocation_id) REFERENCES allocations (id), 
    FOREIGN KEY(donation_id) REFERENCES donations (id), 
    FOREIGN KEY(transport_capacity_id) REFERENCES transport_capacity (id), 
    FOREIGN KEY(driver_user_id) REFERENCES users (id)
);

CREATE TABLE handoff_tokens (
    id UUID NOT NULL, 
    job_id UUID NOT NULL, 
    purpose VARCHAR(24) NOT NULL, 
    token_hash VARCHAR(128) NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    used_at TIMESTAMP WITH TIME ZONE, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_job_purpose_token UNIQUE (job_id, purpose), 
    FOREIGN KEY(job_id) REFERENCES jobs (id) ON DELETE CASCADE
);

CREATE TABLE passport_events (
    id UUID NOT NULL, 
    donation_id UUID NOT NULL, 
    event_type VARCHAR(64) NOT NULL, 
    actor VARCHAR(160) NOT NULL, 
    summary TEXT NOT NULL, 
    metadata_json JSON NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(donation_id) REFERENCES donations (id)
);

CREATE TABLE funds (
    id UUID NOT NULL, 
    sponsor_org_id UUID NOT NULL, 
    channel VARCHAR(32) NOT NULL, 
    restriction VARCHAR(240) NOT NULL, 
    available_paise INTEGER NOT NULL, 
    reserved_paise INTEGER NOT NULL, 
    settled_paise INTEGER NOT NULL, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(sponsor_org_id) REFERENCES organisations (id)
);

CREATE TABLE reservations (
    id UUID NOT NULL, 
    fund_id UUID NOT NULL, 
    job_id UUID NOT NULL, 
    amount_paise INTEGER NOT NULL, 
    status VARCHAR(24) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(fund_id) REFERENCES funds (id), 
    UNIQUE (job_id), 
    FOREIGN KEY(job_id) REFERENCES jobs (id)
);

CREATE TABLE ledger_entries (
    id UUID NOT NULL, 
    fund_id UUID NOT NULL, 
    job_id UUID, 
    state VARCHAR(24) NOT NULL, 
    amount_paise INTEGER NOT NULL, 
    idempotency_key VARCHAR(120) NOT NULL, 
    note TEXT NOT NULL, 
    actor_user_id UUID NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(fund_id) REFERENCES funds (id), 
    FOREIGN KEY(job_id) REFERENCES jobs (id), 
    UNIQUE (idempotency_key), 
    FOREIGN KEY(actor_user_id) REFERENCES users (id)
);

CREATE TABLE payouts (
    id UUID NOT NULL, 
    job_id UUID NOT NULL, 
    reservation_id UUID NOT NULL, 
    approved_by_user_id UUID NOT NULL, 
    amount_paise INTEGER NOT NULL, 
    payment_ref VARCHAR(120) NOT NULL, 
    status VARCHAR(24) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (job_id), 
    FOREIGN KEY(job_id) REFERENCES jobs (id), 
    FOREIGN KEY(reservation_id) REFERENCES reservations (id), 
    FOREIGN KEY(approved_by_user_id) REFERENCES users (id), 
    UNIQUE (payment_ref)
);

CREATE TABLE events (
    id UUID NOT NULL, 
    host_org_id UUID NOT NULL, 
    title VARCHAR(200) NOT NULL, 
    venue_label VARCHAR(240) NOT NULL, 
    lat FLOAT NOT NULL, 
    lng FLOAT NOT NULL, 
    food_ready_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    guest_count INTEGER NOT NULL, 
    est_surplus_min INTEGER NOT NULL, 
    est_surplus_max INTEGER NOT NULL, 
    pre_committed_receiver_ids JSON NOT NULL, 
    pre_positioned_driver_ids JSON NOT NULL, 
    status VARCHAR(32) NOT NULL, 
    triggered_donation_id UUID, 
    is_synthetic BOOLEAN DEFAULT false NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(host_org_id) REFERENCES organisations (id)
);

CREATE TABLE recalls (
    id UUID NOT NULL, 
    donation_id UUID NOT NULL, 
    triggered_by_user_id UUID NOT NULL, 
    reason TEXT NOT NULL, 
    status VARCHAR(24) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(donation_id) REFERENCES donations (id), 
    FOREIGN KEY(triggered_by_user_id) REFERENCES users (id)
);

CREATE TABLE audit_events (
    id UUID NOT NULL, 
    actor_user_id UUID, 
    actor_role VARCHAR(40) NOT NULL, 
    action VARCHAR(80) NOT NULL, 
    entity_type VARCHAR(48) NOT NULL, 
    entity_id VARCHAR(64) NOT NULL, 
    previous_state VARCHAR(48), 
    new_state VARCHAR(48), 
    request_id VARCHAR(64) NOT NULL, 
    detail TEXT NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id)
);

CREATE TABLE idempotency_records (
    id UUID NOT NULL, 
    key VARCHAR(160) NOT NULL, 
    endpoint VARCHAR(120) NOT NULL, 
    status_code INTEGER NOT NULL, 
    response_json JSON NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (key)
);

CREATE TABLE route_cache (
    id UUID NOT NULL, 
    cache_key VARCHAR(120) NOT NULL, 
    distance_km FLOAT NOT NULL, 
    eta_minutes INTEGER NOT NULL, 
    source VARCHAR(32) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (cache_key)
);

CREATE TABLE whatsapp_sessions (
    id UUID NOT NULL, 
    sender_phone VARCHAR(40) NOT NULL, 
    draft_json JSON NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (sender_phone)
);

UPDATE alembic_version SET version_num='20261218_0002' WHERE alembic_version.version_num = '20261217_0001';

-- Running upgrade 20261218_0002 -> 20261218_0003

ALTER TABLE users ADD COLUMN role VARCHAR(40) DEFAULT 'donor' NOT NULL;

ALTER TABLE users ADD COLUMN password_hash VARCHAR(256);

ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT false NOT NULL;

ALTER TABLE users ADD COLUMN approval_status VARCHAR(32) DEFAULT 'PENDING' NOT NULL;

ALTER TABLE users ADD COLUMN failed_login_attempts INTEGER DEFAULT '0' NOT NULL;

ALTER TABLE users ADD COLUMN locked_until TIMESTAMP WITH TIME ZONE;

ALTER TABLE users ADD COLUMN vehicle_type VARCHAR(64);

ALTER TABLE users ADD COLUMN service_area VARCHAR(160);

ALTER TABLE users ADD COLUMN license_ref VARCHAR(120);

ALTER TABLE otp_challenges ADD COLUMN purpose VARCHAR(32) DEFAULT 'LOGIN' NOT NULL;

CREATE TABLE refresh_tokens (
    id UUID NOT NULL, 
    user_id UUID NOT NULL, 
    token_hash VARCHAR(128) NOT NULL, 
    family_id UUID NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    used_at TIMESTAMP WITH TIME ZONE, 
    revoked_at TIMESTAMP WITH TIME ZONE, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
    UNIQUE (token_hash)
);

CREATE INDEX ix_refresh_tokens_user_id ON refresh_tokens (user_id);

CREATE INDEX ix_refresh_tokens_family_id ON refresh_tokens (family_id);

UPDATE alembic_version SET version_num='20261218_0003' WHERE alembic_version.version_num = '20261218_0002';

COMMIT;

