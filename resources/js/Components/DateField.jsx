import React from 'react';

export default function DateField({ value, defaultValue, className = '', ...props }) {
    return (
        <input
            {...props}
            type="date"
            {...(value !== undefined ? { value: value ?? '' } : { defaultValue })}
            className={className}
        />
    );
}
