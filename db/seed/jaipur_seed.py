"""Idempotent synthetic Jaipur pilot seed script (all records strictly flagged is_synthetic=True)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import hash_password
from app.core.config import get_settings
from app.db.models import (
    Demand,
    Donation,
    DonorProfile,
    FundPool,
    Membership,
    Organisation,
    PassportEvent,
    SafetyRuleConfigRecord,
    TransportCapacity,
    User,
    WeddingEvent,
)
from app.db.session import create_db_engine, create_session_factory
from app.services.screening import DEFAULT_RULES_CONFIG, DEFAULT_WEIGHTS_CONFIG


def seed_synthetic_jaipur_data(session: Session) -> dict[str, object]:
    existing = session.execute(
        select(Organisation).where(Organisation.name == "Pink City Heritage Hotel [SYNTHETIC DEMO]")
    ).scalar_one_or_none()
    if existing is not None:
        return {"seeded": False, "message": "Synthetic Jaipur seed already present."}

    now = datetime.now(UTC)

    # Seed users (synthetic local demo accounts — disabled in production)
    demo_pw_hash = hash_password("AnnaSetuDemo!2026")
    admin_u = User(
        email="admin.demo@annasetu.invalid",
        full_name="Zone Admin [LOCAL DEMO ONLY]",
        role="admin",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    safety_u = User(
        email="safety.demo@annasetu.invalid",
        full_name="Safety Lead [LOCAL DEMO ONLY]",
        role="safety_reviewer",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    donor_u = User(
        email="donor.demo@annasetu.invalid",
        full_name="Hotel Chef [LOCAL DEMO ONLY]",
        role="donor",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    rec_a_u = User(
        email="kitchena.demo@annasetu.invalid",
        full_name="Kitchen A Lead [LOCAL DEMO ONLY]",
        role="receiver",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    rec_b_u = User(
        email="shelterb.demo@annasetu.invalid",
        full_name="Shelter B Lead [LOCAL DEMO ONLY]",
        role="receiver",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    rec_c_u = User(
        email="ngoc.demo@annasetu.invalid",
        full_name="NGO C Lead [LOCAL DEMO ONLY]",
        role="receiver",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    rec_d_u = User(
        email="shelterd.demo@annasetu.invalid",
        full_name="Shelter D Lead [LOCAL DEMO ONLY]",
        role="receiver",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    vol_u = User(
        email="volunteer.demo@annasetu.invalid",
        full_name="Rahul EV [LOCAL DEMO ONLY]",
        role="volunteer",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    paid_drv_u = User(
        email="fleet.demo@annasetu.invalid",
        full_name="Paid Van Driver [LOCAL DEMO ONLY]",
        role="volunteer",
        password_hash=demo_pw_hash,
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    sponsor_u = User(
        email="sponsor.demo@annasetu.invalid",
        full_name="CSR Sponsor [SYNTHETIC DEMO]",
        role="admin",
        email_verified=True,
        approval_status="APPROVED",
        is_synthetic=True,
    )
    session.add_all(
        [admin_u, safety_u, donor_u, rec_a_u, rec_b_u, rec_c_u, rec_d_u, vol_u, paid_drv_u, sponsor_u]
    )
    session.flush()

    donor_org = Organisation(
        name="Pink City Heritage Hotel [SYNTHETIC DEMO]",
        role="donor",
        verification_status="VERIFIED",
        address="MI Road, Jaipur",
        license_ref="FSSAI-SYN-001",
        contact_name="Chef Arvind",
        contact_email=donor_u.email,
        lat=26.9154,
        lng=75.8065,
        storage_capabilities=["HOT_HELD", "CHILLED"],
        is_synthetic=True,
    )
    org_a = Organisation(
        name="Community Kitchen A [SYNTHETIC DEMO]",
        role="receiver",
        verification_status="VERIFIED",
        address="Bapu Nagar, Jaipur",
        license_ref="NGO-SYN-A",
        contact_name="Anita",
        contact_email=rec_a_u.email,
        lat=26.8832,
        lng=75.8035,
        storage_capabilities=["HOT_HELD", "CHILLED"],
        dietary_supported=["VEG"],
        is_synthetic=True,
    )
    org_b = Organisation(
        name="Shelter B [SYNTHETIC DEMO]",
        role="receiver",
        verification_status="VERIFIED",
        address="Sindhi Camp, Jaipur",
        license_ref="NGO-SYN-B",
        contact_name="Ramesh",
        contact_email=rec_b_u.email,
        lat=26.9225,
        lng=75.7999,
        storage_capabilities=["HOT_HELD", "CHILLED"],
        dietary_supported=["VEG", "NON_VEG"],
        is_synthetic=True,
    )
    org_c = Organisation(
        name="NGO C [SYNTHETIC DEMO]",
        role="receiver",
        verification_status="VERIFIED",
        address="Raja Park, Jaipur",
        license_ref="NGO-SYN-C",
        contact_name="Kavita",
        contact_email=rec_c_u.email,
        lat=26.8981,
        lng=75.8295,
        storage_capabilities=["HOT_HELD", "CHILLED"],
        dietary_supported=["VEG"],
        is_synthetic=True,
    )
    org_d = Organisation(
        name="Shelter D (Unsuitable Ambient) [SYNTHETIC DEMO]",
        role="receiver",
        verification_status="VERIFIED",
        address="Sodala, Jaipur",
        license_ref="NGO-SYN-D",
        contact_name="Dinesh",
        contact_email=rec_d_u.email,
        lat=26.8998,
        lng=75.7712,
        storage_capabilities=["AMBIENT"],
        dietary_supported=["VEG"],
        is_synthetic=True,
    )
    fleet_org = Organisation(
        name="Jaipur Logistics Fleet [SYNTHETIC DEMO]",
        role="volunteer",
        verification_status="VERIFIED",
        address="Civil Lines, Jaipur",
        contact_name="Fleet Lead",
        contact_email=paid_drv_u.email,
        lat=26.901,
        lng=75.792,
        storage_capabilities=["HOT_HELD", "CHILLED"],
        is_synthetic=True,
    )
    sponsor_org = Organisation(
        name="Jaipur CSR Hunger Pool [SYNTHETIC DEMO]",
        role="sponsor",
        verification_status="VERIFIED",
        address="Jaipur Zone",
        contact_name="CSR Manager",
        contact_email=sponsor_u.email,
        storage_capabilities=[],
        is_synthetic=True,
    )
    session.add_all([donor_org, org_a, org_b, org_c, org_d, fleet_org, sponsor_org])
    session.flush()

    session.add_all(
        [
            Membership(user_id=admin_u.id, organisation_id=donor_org.id, role="admin"),
            Membership(user_id=safety_u.id, organisation_id=donor_org.id, role="safety_reviewer"),
            Membership(user_id=donor_u.id, organisation_id=donor_org.id, role="donor"),
            Membership(user_id=rec_a_u.id, organisation_id=org_a.id, role="receiver"),
            Membership(user_id=rec_b_u.id, organisation_id=org_b.id, role="receiver"),
            Membership(user_id=rec_c_u.id, organisation_id=org_c.id, role="receiver"),
            Membership(user_id=rec_d_u.id, organisation_id=org_d.id, role="receiver"),
            Membership(user_id=vol_u.id, organisation_id=fleet_org.id, role="volunteer"),
            Membership(user_id=paid_drv_u.id, organisation_id=fleet_org.id, role="volunteer"),
            Membership(user_id=sponsor_u.id, organisation_id=sponsor_org.id, role="sponsor"),
            DonorProfile(organisation_id=donor_org.id, normal_max_portions=600),
        ]
    )

    session.add(
        SafetyRuleConfigRecord(
            version=str(DEFAULT_RULES_CONFIG["version"]),
            rules_json=DEFAULT_RULES_CONFIG,
            weights_json=DEFAULT_WEIGHTS_CONFIG,
            is_active=True,
        )
    )

    session.add_all(
        [
            Demand(
                receiver_org_id=org_a.id,
                is_community_fridge=False,
                accepted_dietary=["VEG"],
                storage_capabilities=["HOT_HELD", "CHILLED"],
                required_portions=220,
                remaining_portions=220,
                open_until=now + timedelta(hours=5),
                urgency=0.92,
                is_synthetic=True,
            ),
            Demand(
                receiver_org_id=org_b.id,
                is_community_fridge=False,
                accepted_dietary=["VEG", "NON_VEG"],
                storage_capabilities=["HOT_HELD", "CHILLED"],
                required_portions=150,
                remaining_portions=150,
                open_until=now + timedelta(hours=5),
                urgency=0.88,
                is_synthetic=True,
            ),
            Demand(
                receiver_org_id=org_c.id,
                is_community_fridge=False,
                accepted_dietary=["VEG"],
                storage_capabilities=["HOT_HELD", "CHILLED"],
                required_portions=130,
                remaining_portions=130,
                open_until=now + timedelta(hours=5),
                urgency=0.84,
                is_synthetic=True,
            ),
            Demand(
                receiver_org_id=org_d.id,
                is_community_fridge=False,
                accepted_dietary=["VEG"],
                storage_capabilities=["AMBIENT"],
                required_portions=200,
                remaining_portions=200,
                open_until=now + timedelta(hours=5),
                urgency=0.99,
                is_synthetic=True,
            ),
        ]
    )

    session.add_all(
        [
            TransportCapacity(
                partner_org_id=fleet_org.id,
                driver_user_id=vol_u.id,
                mode="VOLUNTEER",
                vehicle_type="EV Two-Wheeler + Box",
                max_portions=120,
                supports_hot=True,
                supports_chilled=True,
                estimated_rate_paise=0,
                is_synthetic=True,
            ),
            TransportCapacity(
                partner_org_id=fleet_org.id,
                driver_user_id=paid_drv_u.id,
                mode="PAID_FALLBACK",
                vehicle_type="Insulated Van",
                max_portions=550,
                supports_hot=True,
                supports_chilled=True,
                estimated_rate_paise=15000,
                is_synthetic=True,
            ),
        ]
    )

    session.add(
        FundPool(
            sponsor_org_id=sponsor_org.id,
            channel="CSR_PLEDGE",
            restriction="Prepared-food transport only [SYNTHETIC DEMO]",
            available_paise=150_000,
            is_synthetic=True,
        )
    )

    batch_500 = Donation(
        code="AS-1500",
        donor_org_id=donor_org.id,
        food_name="Dal Tadka, Steamed Rice & Roti [SYNTHETIC DEMO]",
        category="COOKED_STAPLES",
        dietary="VEG",
        total_portions=500,
        remaining_portions=500,
        unit="portions",
        prep_at=now - timedelta(minutes=25),
        declared_use_by=now + timedelta(minutes=215),
        pickup_window_end=now + timedelta(minutes=90),
        storage_class="HOT_HELD",
        handling_history="Fresh banquet backup cambros [SYNTHETIC DEMO]",
        already_served=False,
        allergens_declared=True,
        allergens_list=["gluten"],
        temperature_celsius=68.0,
        photo_hash="syn-seed-photo-500",
        donor_declaration=True,
        status="ELIGIBLE",
        is_synthetic=True,
    )
    session.add(batch_500)
    session.flush()
    session.add(
        PassportEvent(
            donation_id=batch_500.id,
            event_type="SEED_ELIGIBLE_BATCH",
            actor="Seed Script",
            summary="500-portion synthetic Jaipur batch pre-approved for matching verification.",
        )
    )

    session.add(
        WeddingEvent(
            host_org_id=donor_org.id,
            title="Heritage Reception Surplus Alert [SYNTHETIC DEMO]",
            venue_label="Tonk Road Lawn, Jaipur",
            food_ready_at=now + timedelta(hours=2),
            guest_count=600,
            est_surplus_min=120,
            est_surplus_max=220,
            status="T2_READY",
            is_synthetic=True,
        )
    )
    session.commit()
    return {"seeded": True, "batch_500_id": str(batch_500.id)}


if __name__ == "__main__":
    settings = get_settings()
    engine = create_db_engine(settings)
    factory = create_session_factory(engine)
    with factory() as db:
        print(seed_synthetic_jaipur_data(db))
