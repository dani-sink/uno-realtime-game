import React from 'react'

const ErrorBanner = ({
    errorMessage,
}) => {
    if (!errorMessage) return null;

    return (
        <div className="error-section">
            <h2>{errorMessage}</h2>
        </div>
    )
}

export default ErrorBanner