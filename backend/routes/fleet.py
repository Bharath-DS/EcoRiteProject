from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.models import DeliveryOrder, Vehicle, get_db
from backend.schemas import (
    DeliveryOrderCreate,
    DeliveryOrderRead,
    VehicleCreate,
    VehicleRead,
)

router = APIRouter()


@router.post("/vehicles", response_model=VehicleRead, status_code=status.HTTP_201_CREATED)
def create_vehicle(payload: VehicleCreate, db: Session = Depends(get_db)) -> Vehicle:
    """Persist a new fleet vehicle in SQLite."""
    vehicle = Vehicle(**payload.model_dump())
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return vehicle


@router.get("/vehicles", response_model=list[VehicleRead])
def list_vehicles(db: Session = Depends(get_db)) -> list[Vehicle]:
    """Return all registered fleet vehicles."""
    return db.query(Vehicle).order_by(Vehicle.id).all()


@router.delete("/vehicles/{vehicle_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vehicle(vehicle_id: int, db: Session = Depends(get_db)) -> None:
    """Remove a vehicle by ID."""
    vehicle = db.get(Vehicle, vehicle_id)
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    db.delete(vehicle)
    db.commit()


@router.post("/orders", response_model=DeliveryOrderRead, status_code=status.HTTP_201_CREATED)
def create_order(payload: DeliveryOrderCreate, db: Session = Depends(get_db)) -> DeliveryOrder:
    """Persist a new delivery order in SQLite."""
    order = DeliveryOrder(**payload.model_dump())
    db.add(order)
    db.commit()
    db.refresh(order)
    return order


@router.get("/orders", response_model=list[DeliveryOrderRead])
def list_orders(db: Session = Depends(get_db)) -> list[DeliveryOrder]:
    """Return all registered delivery orders."""
    return db.query(DeliveryOrder).order_by(DeliveryOrder.id).all()


@router.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_order(order_id: int, db: Session = Depends(get_db)) -> None:
    """Remove a delivery order by ID."""
    order = db.get(DeliveryOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Delivery order not found")
    db.delete(order)
    db.commit()
